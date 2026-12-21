import { randomBytes } from "node:crypto";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { hasPostgres, sql } from "./postgres.js";

neonConfig.webSocketConstructor = ws;

/** Locked R33L home pricing (13 Dec 2026). */
export const TOPUP_MINI_CREDITS = 100;
export const TOPUP_MINI_USD_CENTS = 500;
export const TOPUP_BOOST_CREDITS = 350;
export const TOPUP_BOOST_USD_CENTS = 1500;
export const STARTER_MONTHLY_CREDITS = 380;
export const STARTER_MONTHLY_USD_CENTS = 1900;

/** Public credit menu (Studio). */
export const CREDIT_MENU = {
  studio_generate: 12,
  render: 35,
  bundle: 40,
} as const;

/** Named menu lines for route metering (keep in sync with CREDIT_MENU / billing UI). */
export const STUDIO_GENERATE_CREDITS = CREDIT_MENU.studio_generate;
/** One short-band reel in legacy credits (see `api/_lib/reels.ts`). */
export const MEDIA_RENDER_CREDITS = CREDIT_MENU.render;
export const BUNDLE_SESSION_CREDITS = CREDIT_MENU.bundle;

export const MIN_CREDITS_PER_GENERATE = 5;
export const RECIPE_LLM_SURCHARGE_CREDITS = 3;

export type CreditLedgerKind =
  | "purchase"
  | "grant"
  | "spend"
  | "refund"
  | "adjustment";

export interface TokenUsageLike {
  inputTokens: number;
  outputTokens: number;
}

export interface CreditMutationResult {
  ledgerId: string;
  balanceAfter: number;
  deltaCredits: number;
  duplicated: boolean;
}

export class InsufficientCreditsError extends Error {
  readonly code = "insufficient_credits" as const;
  constructor(
    readonly balance: number,
    readonly required: number,
  ) {
    super(`Need ${required} credits; balance is ${balance}`);
    this.name = "InsufficientCreditsError";
  }
}

export function isBillingAdmin(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = env.BILLING_ADMIN_EMAILS?.trim();
  if (!raw) return false;
  const normalized = email.trim().toLowerCase();
  return raw
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

/** Hybrid token formula; tune from xAI invoices. Menu items may use fixed CREDIT_MENU instead. */
/** Credits to charge after a successful /api/generate (deferred bundle: single studio line). */
export function creditsForGenerateSuccess(params: {
  stub: boolean;
  usage?: TokenUsageLike;
}): number {
  const u = params.usage;
  // Live xAI calls accrue usage even when recipe path stubs (overall stub: true).
  if (u && (u.inputTokens > 0 || u.outputTokens > 0)) {
    return creditsForUsage(u);
  }
  if (params.stub) return 0;
  return CREDIT_MENU.studio_generate;
}

export function creditsForUsage(
  usage: TokenUsageLike,
  opts: { includeRecipeSurcharge?: boolean } = {},
): number {
  const inputK = Math.max(0, usage.inputTokens) / 1000;
  const outputK = Math.max(0, usage.outputTokens) / 1000;
  const fromTokens = Math.ceil(0.15 * inputK + 0.6 * outputK);
  let credits = Math.max(MIN_CREDITS_PER_GENERATE, fromTokens);
  if (opts.includeRecipeSurcharge) {
    credits += RECIPE_LLM_SURCHARGE_CREDITS;
  }
  return credits;
}

/** If a ledger row already exists for this key, return the recorded outcome. */
export function idempotentLedgerResult(row: {
  id: string;
  balance_after: number;
  delta_credits: number;
}): CreditMutationResult {
  return {
    ledgerId: row.id,
    balanceAfter: row.balance_after,
    deltaCredits: row.delta_credits,
    duplicated: true,
  };
}

function newLedgerId(): string {
  return `cred_${randomBytes(8).toString("hex")}`;
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "23505"
  );
}

export async function fetchLedgerByIdempotencyKey(
  idempotencyKey: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ id: string; balance_after: number; delta_credits: number } | null> {
  if (!hasPostgres(env)) return null;
  const { rows } = await sql<{
    id: string;
    balance_after: number;
    delta_credits: number;
  }>`
    SELECT id, balance_after, delta_credits
    FROM credit_ledger
    WHERE idempotency_key = ${idempotencyKey}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

async function runWalletTransaction<T>(
  fn: (query: {
    (text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  }) => Promise<T>,
): Promise<T> {
  const url = process.env.POSTGRES_URL?.trim();
  if (!url) {
    throw new Error("POSTGRES_URL is not configured");
  }
  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn((text, params) => client.query(text, params));
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function ensureWallet(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  await sql`
    INSERT INTO credit_wallets (user_id)
    VALUES (${userId})
    ON CONFLICT (user_id) DO NOTHING
  `;
}

export async function getWalletBalance(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  if (!hasPostgres(env)) return 0;
  await ensureWallet(userId, env);
  const { rows } = await sql<{ balance_credits: number }>`
    SELECT balance_credits FROM credit_wallets WHERE user_id = ${userId} LIMIT 1
  `;
  return Number(rows[0]?.balance_credits ?? 0);
}

export interface GrantCreditsParams {
  userId: string;
  credits: number;
  kind: Exclude<CreditLedgerKind, "spend">;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
}

export async function grantCredits(
  params: GrantCreditsParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CreditMutationResult> {
  if (!hasPostgres(env)) {
    throw new Error("Postgres is not configured");
  }
  const credits = Math.floor(params.credits);
  if (credits <= 0) {
    throw new Error("grantCredits: credits must be positive");
  }

  const existing = await fetchLedgerByIdempotencyKey(
    params.idempotencyKey,
    env,
  );
  if (existing) {
    return idempotentLedgerResult(existing);
  }

  const ledgerId = newLedgerId();
  const deltaCredits = credits;

  try {
    const balanceAfter = await runWalletTransaction(async (query) => {
      const locked = await query(
        `SELECT balance_credits FROM credit_wallets WHERE user_id = $1 FOR UPDATE`,
        [params.userId],
      );
      const current = (locked.rows[0]?.balance_credits as number | undefined) ?? null;
      if (current === null) {
        await query(
          `INSERT INTO credit_wallets (user_id, balance_credits) VALUES ($1, 0)`,
          [params.userId],
        );
      }
      const row = await query(
        `SELECT balance_credits FROM credit_wallets WHERE user_id = $1 FOR UPDATE`,
        [params.userId],
      );
      const before = Number(row.rows[0]?.balance_credits ?? 0);
      const after = before + deltaCredits;
      await query(
        `UPDATE credit_wallets SET balance_credits = $2, updated_at = NOW() WHERE user_id = $1`,
        [params.userId, after],
      );
      await query(
        `INSERT INTO credit_ledger (
          id, user_id, delta_credits, balance_after, kind, idempotency_key,
          stripe_checkout_session_id, stripe_payment_intent_id, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          ledgerId,
          params.userId,
          deltaCredits,
          after,
          params.kind,
          params.idempotencyKey,
          params.stripeCheckoutSessionId ?? null,
          params.stripePaymentIntentId ?? null,
          params.metadata ? JSON.stringify(params.metadata) : null,
        ],
      );
      return after;
    });

    return {
      ledgerId,
      balanceAfter,
      deltaCredits,
      duplicated: false,
    };
  } catch (err) {
    if (isUniqueViolation(err)) {
      const row = await fetchLedgerByIdempotencyKey(
        params.idempotencyKey,
        env,
      );
      if (row) return idempotentLedgerResult(row);
    }
    throw err;
  }
}

/** Idempotent marker row (delta 0) for dedup keys such as render input hashes. */
export async function ensureLedgerMarker(
  params: {
    userId: string;
    idempotencyKey: string;
    metadata?: Record<string, unknown>;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;

  const existing = await fetchLedgerByIdempotencyKey(
    params.idempotencyKey,
    env,
  );
  if (existing) return;

  const ledgerId = newLedgerId();
  const balance = await getWalletBalance(params.userId, env);

  try {
    await sql`
      INSERT INTO credit_ledger (
        id, user_id, delta_credits, balance_after, kind, idempotency_key, metadata
      ) VALUES (
        ${ledgerId},
        ${params.userId},
        0,
        ${balance},
        'adjustment',
        ${params.idempotencyKey},
        ${params.metadata ? JSON.stringify(params.metadata) : null}
      )
    `;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }
}

export async function getWalletReelBalance(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  const { walletReelsFromCredits } = await import("./reels.js");
  if (!hasPostgres(env)) return 0;
  await ensureWallet(userId, env);
  const { rows } = await sql<{
    balance_credits: number;
    balance_reels: number | null;
  }>`
    SELECT balance_credits, balance_reels
    FROM credit_wallets
    WHERE user_id = ${userId}
    LIMIT 1
  `;
  const reelsCol = rows[0]?.balance_reels;
  if (typeof reelsCol === "number" && Number.isFinite(reelsCol)) {
    return Math.max(0, Math.floor(reelsCol));
  }
  return walletReelsFromCredits(Number(rows[0]?.balance_credits ?? 0));
}

export interface SpendCreditsParams {
  userId: string;
  credits: number;
  idempotencyKey: string;
  usageEventId?: string;
  metadata?: Record<string, unknown>;
}

export async function spendCredits(
  params: SpendCreditsParams,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CreditMutationResult> {
  if (!hasPostgres(env)) {
    throw new Error("Postgres is not configured");
  }
  const cost = Math.floor(params.credits);
  if (cost <= 0) {
    throw new Error("spendCredits: credits must be positive");
  }

  const existing = await fetchLedgerByIdempotencyKey(
    params.idempotencyKey,
    env,
  );
  if (existing) {
    return idempotentLedgerResult(existing);
  }

  const ledgerId = newLedgerId();
  const deltaCredits = -cost;

  try {
    const balanceAfter = await runWalletTransaction(async (query) => {
      const locked = await query(
        `SELECT balance_credits FROM credit_wallets WHERE user_id = $1 FOR UPDATE`,
        [params.userId],
      );
      if (!locked.rows[0]) {
        throw new InsufficientCreditsError(0, cost);
      }
      const before = Number(locked.rows[0].balance_credits);
      if (before < cost) {
        throw new InsufficientCreditsError(before, cost);
      }
      const after = before - cost;
      await query(
        `UPDATE credit_wallets SET balance_credits = $2, updated_at = NOW() WHERE user_id = $1`,
        [params.userId, after],
      );
      await query(
        `INSERT INTO credit_ledger (
          id, user_id, delta_credits, balance_after, kind, idempotency_key,
          usage_event_id, metadata
        ) VALUES ($1, $2, $3, $4, 'spend', $5, $6, $7)`,
        [
          ledgerId,
          params.userId,
          deltaCredits,
          after,
          params.idempotencyKey,
          params.usageEventId ?? null,
          params.metadata ? JSON.stringify(params.metadata) : null,
        ],
      );
      return after;
    });

    return {
      ledgerId,
      balanceAfter,
      deltaCredits,
      duplicated: false,
    };
  } catch (err) {
    if (isUniqueViolation(err)) {
      const row = await fetchLedgerByIdempotencyKey(
        params.idempotencyKey,
        env,
      );
      if (row) return idempotentLedgerResult(row);
    }
    throw err;
  }
}

/** Purchased top-ups: 12-month expiry recorded on ledger metadata (v1 single balance). */
export function purchasedTopupMetadata(grantedAt: Date = new Date()): Record<string, unknown> {
  const expires = new Date(grantedAt);
  expires.setUTCMonth(expires.getUTCMonth() + 12);
  return {
    grantScope: "purchased",
    expiresAt: expires.toISOString(),
  };
}

/** Subscription monthly grant: no rollover; expiry at end of period. */
export function subscriptionGrantMetadata(
  periodEnd: Date,
  opts: { sku?: string; credits?: number } = {},
): Record<string, unknown> {
  return {
    grantScope: "subscription",
    expiresAt: periodEnd.toISOString(),
    sku: opts.sku ?? "starter_monthly",
    credits: opts.credits ?? STARTER_MONTHLY_CREDITS,
  };
}