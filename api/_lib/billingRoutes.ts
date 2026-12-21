import type { VercelRequest, VercelResponse } from "@vercel/node";
import Stripe from "stripe";
import { parseSessionCookie } from "./authSession.js";
import {
  TOPUP_BOOST_CREDITS,
  TOPUP_MINI_CREDITS,
  grantCredits,
  getWalletBalance,
  getWalletReelBalance,
  purchasedTopupMetadata,
} from "./credits.js";
import { getFreeWatermarkedTrialState } from "./exportTrial.js";
import { walletReelsFromCredits } from "./reels.js";
import { hasPostgres, sql } from "./postgres.js";
import {
  parseJsonBody,
  readRawBody,
  readStripeWebhookRawBody,
} from "./requestBody.js";
import { upsertUser } from "./users.js";

export { readRawBody };

const BILLING_API_PREFIX = "/api/billing";

export const TOPUP_SKU_MINI = "topup_mini" as const;
export const TOPUP_SKU_BOOST = "topup_boost" as const;
export type TopupSku = typeof TOPUP_SKU_MINI | typeof TOPUP_SKU_BOOST;

export function billingPathSegmentsFromUrl(url: string): string[] {
  try {
    const pathname = new URL(url, "http://n").pathname.replace(/\/+$/, "");
    if (pathname === BILLING_API_PREFIX) return [];
    if (!pathname.startsWith(`${BILLING_API_PREFIX}/`)) return [];
    return pathname
      .slice(BILLING_API_PREFIX.length + 1)
      .split("/")
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function billingPathSegments(
  query: VercelRequest["query"],
  requestUrl?: string,
): string[] {
  const raw = query.path;
  let fromQuery: string[] = [];
  if (raw != null) {
    if (typeof raw === "string") fromQuery = raw ? [raw] : [];
    else fromQuery = raw.filter(Boolean);
  }
  if (fromQuery.length > 0) return fromQuery;
  if (requestUrl) return billingPathSegmentsFromUrl(requestUrl);
  return [];
}

export function appBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.APP_URL ?? "http://localhost:5173").replace(/\/+$/, "");
}

export function billingReturnUrl(env: NodeJS.ProcessEnv = process.env): string {
  return `${appBaseUrl(env)}/settings/billing`;
}

export function creditsForTopupSku(sku: string): number | null {
  switch (sku) {
    case TOPUP_SKU_MINI:
      return TOPUP_MINI_CREDITS;
    case TOPUP_SKU_BOOST:
      return TOPUP_BOOST_CREDITS;
    default:
      return null;
  }
}

export function stripeCheckoutIdempotencyKey(sessionId: string): string {
  return `stripe:checkout:${sessionId}`;
}

export interface CheckoutSessionLike {
  id: string;
  client_reference_id?: string | null;
  metadata?: Stripe.Metadata | null;
  payment_status?: string | null;
  payment_intent?: string | Stripe.PaymentIntent | null;
  customer_details?: Stripe.Checkout.Session.CustomerDetails | null;
}

export function userIdFromCheckoutSession(session: CheckoutSessionLike): string | null {
  const ref = session.client_reference_id?.trim();
  if (ref) return ref;
  const meta = session.metadata?.userId?.trim();
  return meta || null;
}

export function skuFromCheckoutSession(session: CheckoutSessionLike): TopupSku | null {
  const sku = session.metadata?.sku?.trim();
  if (sku === TOPUP_SKU_MINI || sku === TOPUP_SKU_BOOST) return sku;
  return null;
}

export function paymentIntentIdFromSession(
  session: CheckoutSessionLike,
): string | undefined {
  const pi = session.payment_intent;
  if (!pi) return undefined;
  return typeof pi === "string" ? pi : pi.id;
}

export interface FulfillCheckoutDeps {
  grantCredits: typeof grantCredits;
}

const defaultFulfillDeps: FulfillCheckoutDeps = { grantCredits };

export async function fulfillCheckoutSession(
  session: CheckoutSessionLike,
  env: NodeJS.ProcessEnv = process.env,
  deps: FulfillCheckoutDeps = defaultFulfillDeps,
): Promise<{ fulfilled: boolean; reason?: string; result?: Awaited<ReturnType<typeof grantCredits>> }> {
  if (session.payment_status && session.payment_status !== "paid") {
    return { fulfilled: false, reason: "payment_not_paid" };
  }
  const userId = userIdFromCheckoutSession(session);
  if (!userId) {
    return { fulfilled: false, reason: "missing_user_id" };
  }
  const sku = skuFromCheckoutSession(session);
  if (!sku) {
    return { fulfilled: false, reason: "missing_or_invalid_sku" };
  }
  const credits = creditsForTopupSku(sku);
  if (credits == null) {
    return { fulfilled: false, reason: "missing_or_invalid_sku" };
  }

  const email = session.customer_details?.email ?? undefined;
  await upsertUser(userId, email, env);

  const result = await deps.grantCredits(
    {
      userId,
      credits,
      kind: "purchase",
      idempotencyKey: stripeCheckoutIdempotencyKey(session.id),
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: paymentIntentIdFromSession(session),
      metadata: {
        sku,
        source: "stripe_checkout",
        ...purchasedTopupMetadata(),
      },
    },
    env,
  );

  return { fulfilled: true, result };
}

function stripeClient(env: NodeJS.ProcessEnv): Stripe | null {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" });
}

function priceIdForSku(
  sku: TopupSku,
  env: NodeJS.ProcessEnv,
): string | null {
  if (sku === TOPUP_SKU_MINI) {
    return env.STRIPE_PRICE_TOPUP_MINI?.trim() || null;
  }
  return env.STRIPE_PRICE_TOPUP_BOOST?.trim() || null;
}

async function parseCheckoutBody(
  req: VercelRequest,
): Promise<{ sku?: string }> {
  return (await parseJsonBody<{ sku?: string }>(req)) ?? {};
}

export async function handleBillingCheckout(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const session = parseSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  if (!hasPostgres(process.env)) {
    res.status(503).json({ error: "Billing is not configured" });
    return;
  }

  await upsertUser(session.userId, session.email, process.env);

  const stripe = stripeClient(process.env);
  if (!stripe) {
    res.status(503).json({ error: "Stripe is not configured" });
    return;
  }

  const { sku: rawSku } = await parseCheckoutBody(req);
  const sku = rawSku?.trim();
  if (sku !== TOPUP_SKU_MINI && sku !== TOPUP_SKU_BOOST) {
    res.status(400).json({
      error: "Invalid sku",
      allowed: [TOPUP_SKU_MINI, TOPUP_SKU_BOOST],
    });
    return;
  }

  const priceId = priceIdForSku(sku, process.env);
  if (!priceId) {
    res.status(503).json({ error: "Stripe price is not configured for this sku" });
    return;
  }

  await upsertUser(session.userId, session.email, process.env);

  const base = billingReturnUrl(process.env);
  try {
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: session.userId,
      metadata: {
        userId: session.userId,
        sku,
      },
      success_url: `${base}?checkout=success`,
      cancel_url: `${base}?checkout=cancel`,
    });

    if (!checkoutSession.url) {
      res.status(500).json({ error: "Could not start checkout" });
      return;
    }

    res.status(200).json({
      url: checkoutSession.url,
      sessionId: checkoutSession.id,
    });
  } catch (err) {
    console.error("POST /api/billing/checkout failed", err);
    res.status(500).json({ error: "Could not start checkout" });
  }
}

export interface LedgerListRow {
  id: string;
  deltaCredits: number;
  balanceAfter: number;
  kind: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export async function listRecentLedger(
  userId: string,
  limit = 20,
  env: NodeJS.ProcessEnv = process.env,
): Promise<LedgerListRow[]> {
  const capped = Math.min(Math.max(1, limit), 50);
  const { rows } = await sql<{
    id: string;
    delta_credits: number;
    balance_after: number;
    kind: string;
    metadata: Record<string, unknown> | null;
    created_at: Date;
  }>`
    SELECT id, delta_credits, balance_after, kind, metadata, created_at
    FROM credit_ledger
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
    LIMIT ${capped}
  `;
  return rows.map((row) => ({
    id: row.id,
    deltaCredits: row.delta_credits,
    balanceAfter: row.balance_after,
    kind: row.kind,
    metadata: row.metadata,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  }));
}

export async function handleBillingBalance(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const session = parseSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  if (!hasPostgres(process.env)) {
    res.status(503).json({ error: "Billing is not configured" });
    return;
  }

  try {
    await upsertUser(session.userId, session.email, process.env);
    const balance = await getWalletBalance(session.userId, process.env);
    const balanceReels = await getWalletReelBalance(session.userId, process.env);
    const trial = await getFreeWatermarkedTrialState(session.userId, process.env);
    const ledger = await listRecentLedger(session.userId, 20, process.env);
    res.status(200).json({
      balance,
      balanceReels,
      /** Whole reels inferred from credits when reel column unset (backward compat). */
      legacyReelsFromCredits: walletReelsFromCredits(balance),
      freeWatermarkedTrialAvailable: trial.available,
      ledger,
    });
  } catch (err) {
    console.error("GET /api/billing/balance failed", err);
    res.status(500).json({ error: "Could not load balance" });
  }
}

async function dispatchStripeWebhookEvent(
  event: Stripe.Event,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const outcome = await fulfillCheckoutSession(
        {
          id: session.id,
          client_reference_id: session.client_reference_id,
          metadata: session.metadata,
          payment_status: session.payment_status,
          payment_intent: session.payment_intent,
          customer_details: session.customer_details,
        },
        env,
      );
      if (!outcome.fulfilled) {
        console.warn("checkout.session.completed not fulfilled", {
          sessionId: session.id,
          reason: outcome.reason,
        });
      }
    }
  } catch (err) {
    console.error("Stripe webhook handler failed", err);
    return { status: 500, body: { error: "Webhook handler failed" } };
  }

  return { status: 200, body: { received: true } };
}

function webhookConfigError(
  env: NodeJS.ProcessEnv,
): { status: number; body: Record<string, unknown> } | null {
  if (!hasPostgres(env)) {
    return { status: 503, body: { error: "Billing is not configured" } };
  }
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
  const stripe = stripeClient(env);
  if (!stripe || !webhookSecret) {
    return { status: 503, body: { error: "Stripe webhook is not configured" } };
  }
  return null;
}

async function constructStripeEvent(
  raw: Buffer,
  sig: string,
  env: NodeJS.ProcessEnv,
): Promise<
  | { ok: true; event: Stripe.Event }
  | { ok: false; status: number; body: Record<string, unknown> }
> {
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
  const stripe = stripeClient(env);
  if (!stripe || !webhookSecret) {
    return {
      ok: false,
      status: 503,
      body: { error: "Stripe webhook is not configured" },
    };
  }

  try {
    const event = stripe.webhooks.constructEvent(raw, sig, webhookSecret);
    return { ok: true, event };
  } catch (err) {
    console.error("Stripe webhook signature verification failed", err);
    return {
      ok: false,
      status: 400,
      body: { error: "Invalid webhook signature" },
    };
  }
}

/** Production webhook entry (unparsed body via standard Request). */
export async function handleStripeWebhookRequest(
  request: Request,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: { Allow: "POST" } },
    );
  }

  const configErr = webhookConfigError(env);
  if (configErr) {
    return Response.json(configErr.body, { status: configErr.status });
  }

  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return Response.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  const raw = Buffer.from(await request.arrayBuffer());
  const built = await constructStripeEvent(raw, sig, env);
  if (!built.ok) {
    return Response.json(built.body, { status: built.status });
  }

  const outcome = await dispatchStripeWebhookEvent(built.event, env);
  return Response.json(outcome.body, { status: outcome.status });
}

export async function handleStripeWebhook(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const configErr = webhookConfigError(process.env);
  if (configErr) {
    res.status(configErr.status).json(configErr.body);
    return;
  }

  const sig = req.headers["stripe-signature"];
  if (!sig || Array.isArray(sig)) {
    res.status(400).json({ error: "Missing stripe-signature" });
    return;
  }

  let raw: Buffer;
  try {
    raw = await readStripeWebhookRawBody(req);
  } catch (err) {
    console.error("Stripe webhook signature verification failed", err);
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  const built = await constructStripeEvent(raw, sig, process.env);
  if (!built.ok) {
    res.status(built.status).json(built.body);
    return;
  }

  const outcome = await dispatchStripeWebhookEvent(built.event, process.env);
  res.status(outcome.status).json(outcome.body);
}

export async function handleBillingCatchAll(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<void> {
  const head = segments[0] ?? "";
  switch (head) {
    case "checkout":
      await handleBillingCheckout(req, res);
      return;
    case "balance":
      await handleBillingBalance(req, res);
      return;
    case "webhook":
      await handleStripeWebhook(req, res);
      return;
    default:
      res.status(404).json({ error: "Not found" });
  }
}