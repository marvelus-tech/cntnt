import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isApiKeyBearerSecret } from "./apiKeys.js";
import {
  InsufficientCreditsError,
  MEDIA_RENDER_CREDITS,
  ensureWallet,
  getWalletBalance,
  grantCredits,
  isBillingAdmin,
  spendCredits,
} from "./credits.js";
import { hasPostgres } from "./postgres.js";
import {
  isApiKeyPrincipal,
  resolvePrincipal,
  type Principal,
} from "./resolvePrincipal.js";

export const MEDIA_RENDER_BILLING_PATH = "/settings/billing";

function isProduction(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production";
}

function mediaRenderBillingScope(renderSections?: string[]): string {
  return renderSections?.length ?
      `partial:${[...renderSections].sort().join(",")}`
    : "full";
}

export function mediaRenderIdempotencyKey(
  jobId: string,
  jobUpdatedAt: string,
  renderSections?: string[],
): string {
  return `spend:media-render:${jobId}:${mediaRenderBillingScope(renderSections)}:${jobUpdatedAt}`;
}

export function mediaRenderRefundIdempotencyKey(
  jobId: string,
  jobUpdatedAt: string,
  renderSections?: string[],
): string {
  return `refund:media-render:${jobId}:${mediaRenderBillingScope(renderSections)}:${jobUpdatedAt}`;
}

export async function resolveMediaRenderPrincipal(
  req: VercelRequest,
  res: VercelResponse,
): Promise<Principal | null> {
  const principal = await resolvePrincipal(req, process.env);
  if (principal) return principal;

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader?.startsWith("Bearer ") ?
      authHeader.slice("Bearer ".length).trim()
    : "";
  const bearer = bearerToken && isApiKeyBearerSecret(bearerToken);
  if (bearer && !process.env.POSTGRES_URL?.trim()) {
    res.status(503).json({
      error: "API key auth requires POSTGRES_URL",
      hint: "Configure Vercel Postgres or sign in with the web app",
    });
    return null;
  }

  res.status(401).json({
    error: "Sign in required",
    hint: "Use session cookie or Authorization: Bearer soshl_… (cntnt_… still accepted)",
  });
  return null;
}

export function rejectMediaRenderWithoutPostgres(
  res: VercelResponse,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (isProduction(env) && !hasPostgres(env)) {
    res.status(503).json({
      error: "Billing database required in production",
      hint: "Configure POSTGRES_URL (Neon) before serving media renders",
    });
    return true;
  }
  return false;
}

export function respondInsufficientCredits(
  res: VercelResponse,
  balance: number,
  required: number = MEDIA_RENDER_CREDITS,
): void {
  res.status(402).json({
    error: "Insufficient credits",
    code: "insufficient_credits",
    balance,
    required,
    buyUrl: MEDIA_RENDER_BILLING_PATH,
  });
}

/** Pre-check wallet (no spend). Returns false if the response was already sent. */
export async function ensureMediaRenderAffordable(
  principal: Principal,
  res: VercelResponse,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  if (isBillingAdmin(principal.email, env)) return true;

  await ensureWallet(principal.userId, env);
  const balance = await getWalletBalance(principal.userId, env);
  if (balance < MEDIA_RENDER_CREDITS) {
    respondInsufficientCredits(res, balance);
    return false;
  }
  return true;
}

/**
 * Debit render credits when a job is accepted for Modal (or local mock completion).
 * Idempotency key includes job `updatedAt` so partial re-renders and new passes bill separately;
 * retries with the same job snapshot replay the ledger row without a second charge.
 */
export async function spendMediaRenderCredits(
  principal: Principal,
  res: VercelResponse,
  params: {
    jobId: string;
    jobUpdatedAt: string;
    renderSections?: string[];
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  if (isBillingAdmin(principal.email, env)) return true;

  try {
    await spendCredits(
      {
        userId: principal.userId,
        credits: MEDIA_RENDER_CREDITS,
        idempotencyKey: mediaRenderIdempotencyKey(
          params.jobId,
          params.jobUpdatedAt,
          params.renderSections,
        ),
        metadata: {
          jobId: params.jobId,
          menu: MEDIA_RENDER_CREDITS,
          renderSections: params.renderSections ?? null,
          source: isApiKeyPrincipal(principal) ? "api" : "web",
        },
      },
      env,
    );
    return true;
  } catch (e) {
    if (e instanceof InsufficientCreditsError) {
      respondInsufficientCredits(res, e.balance, e.required);
      return false;
    }
    throw e;
  }
}

/** Idempotent refund when a billed render never completes (failed trigger or export). */
export async function refundMediaRenderCredits(
  principal: Principal,
  params: {
    jobId: string;
    jobUpdatedAt: string;
    renderSections?: string[];
    reason: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  if (isBillingAdmin(principal.email, env)) return;

  await grantCredits(
    {
      userId: principal.userId,
      credits: MEDIA_RENDER_CREDITS,
      kind: "refund",
      idempotencyKey: mediaRenderRefundIdempotencyKey(
        params.jobId,
        params.jobUpdatedAt,
        params.renderSections,
      ),
      metadata: {
        jobId: params.jobId,
        menu: MEDIA_RENDER_CREDITS,
        renderSections: params.renderSections ?? null,
        reason: params.reason,
        source: isApiKeyPrincipal(principal) ? "api" : "web",
      },
    },
    env,
  );
}