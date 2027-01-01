import type { VercelRequest, VercelResponse } from "@vercel/node";
import Stripe from "stripe";
import { resolveSessionCookie } from "./authSession.js";
import {
  TOPUP_BOOST_CREDITS,
  TOPUP_MINI_CREDITS,
  getWalletBalance,
  getWalletReelBalance,
  isBillingAdmin,
} from "./credits.js";
import {
  BILLING_SKU_CREATOR_TOPUP,
  HYBRID_BILLING_SKUS,
  TOPUP_SKU_BOOST,
  TOPUP_SKU_MINI,
  catalogForSku,
  creditsForBillingSku,
  publicCatalogPayload,
} from "./billingCatalog.js";
import {
  checkoutLineItemForSku,
  parseCheckoutSku,
} from "./billingCheckout.js";
import { getFreeWatermarkedTrialState } from "./exportTrial.js";
import {
  fulfillCheckoutSession,
  fulfillPaidInvoice,
  skuFromCheckoutSession,
  stripeCheckoutIdempotencyKey,
  subscriptionIdFromSession,
  syncCreatorSubscriptionFromStripe,
  userIdFromCheckoutSession,
} from "./billingFulfillment.js";
import { hasActiveCreatorMonthly } from "./billingSubscriptions.js";
import { walletReelsFromCredits } from "./reels.js";
import { hasPostgres, sql } from "./postgres.js";
import {
  parseJsonBody,
  readRawBody,
  readStripeWebhookRawBody,
} from "./requestBody.js";
import { upsertUser } from "./users.js";

export { readRawBody };
export {
  TOPUP_SKU_MINI,
  TOPUP_SKU_BOOST,
  creditsForBillingSku as creditsForTopupSku,
  fulfillCheckoutSession,
  skuFromCheckoutSession,
  stripeCheckoutIdempotencyKey,
  userIdFromCheckoutSession,
};

const BILLING_API_PREFIX = "/api/billing";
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

function stripeClient(env: NodeJS.ProcessEnv): Stripe | null {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" });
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

  const session = await resolveSessionCookie(req, process.env);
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
  const sku = parseCheckoutSku(rawSku);
  if (!sku) {
    res.status(400).json({
      error: "Invalid sku",
      allowed: [...HYBRID_BILLING_SKUS, TOPUP_SKU_MINI, TOPUP_SKU_BOOST],
    });
    return;
  }

  const def = catalogForSku(sku);
  if (def.requiresActiveCreatorMonthly) {
    const active = await hasActiveCreatorMonthly(session.userId, process.env);
    if (!active) {
      res.status(403).json({
        error: "Creator Monthly subscription required",
        code: "creator_monthly_required",
        buyUrl: "/settings/billing",
      });
      return;
    }
  }

  const base = billingReturnUrl(process.env);
  const lineItem = checkoutLineItemForSku(sku, process.env);

  try {
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: def.checkoutMode,
      line_items: [lineItem],
      client_reference_id: session.userId,
      metadata: {
        userId: session.userId,
        sku,
      },
      ...(def.checkoutMode === "subscription"
        ? {
            subscription_data: {
              metadata: {
                userId: session.userId,
                sku,
              },
            },
          }
        : {}),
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

export async function handleBillingCatalog(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  res.status(200).json(publicCatalogPayload());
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

  const session = await resolveSessionCookie(req, process.env);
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
    const creatorMonthlyActive = await hasActiveCreatorMonthly(
      session.userId,
      process.env,
    );
    const ledger = await listRecentLedger(session.userId, 20, process.env);
    res.status(200).json({
      balance,
      balanceReels,
      legacyReelsFromCredits: walletReelsFromCredits(balance),
      freeWatermarkedTrialAvailable: trial.available,
      creatorMonthlyActive,
      billingAdmin: isBillingAdmin(session.email, process.env),
      catalog: publicCatalogPayload(),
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
  const stripe = stripeClient(env);
  if (!stripe) {
    return { status: 503, body: { error: "Stripe is not configured" } };
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = userIdFromCheckoutSession(session);
      const subId = subscriptionIdFromSession(session);

      if (session.mode === "subscription" && userId && subId) {
        await syncCreatorSubscriptionFromStripe(stripe, subId, userId, env);
      }

      const outcome = await fulfillCheckoutSession(
        {
          id: session.id,
          client_reference_id: session.client_reference_id,
          metadata: session.metadata,
          payment_status: session.payment_status,
          payment_intent: session.payment_intent,
          customer_details: session.customer_details,
          mode: session.mode,
          subscription: session.subscription,
          customer: session.customer,
        },
        env,
      );
      if (!outcome.fulfilled && outcome.reason !== "subscription_deferred_to_invoice") {
        console.warn("checkout.session.completed not fulfilled", {
          sessionId: session.id,
          reason: outcome.reason,
        });
      }
    }

    if (event.type === "invoice.paid") {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId =
        typeof invoice.subscription === "string"
          ? invoice.subscription
          : invoice.subscription?.id;
      if (subscriptionId) {
        const sub = await stripe.subscriptions.retrieve(subscriptionId);
        const userId = sub.metadata?.userId?.trim();
        if (userId) {
          await syncCreatorSubscriptionFromStripe(stripe, sub.id, userId, env);
        }
      }
      const invoiceOutcome = await fulfillPaidInvoice(invoice, env, undefined, stripe);
      if (!invoiceOutcome.fulfilled) {
        console.warn("invoice.paid not fulfilled", {
          invoiceId: invoice.id,
          reason: invoiceOutcome.reason,
        });
      }
    }

    if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId?.trim();
      if (userId) {
        await syncCreatorSubscriptionFromStripe(stripe, sub.id, userId, env);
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
    case "catalog":
      await handleBillingCatalog(req, res);
      return;
    case "webhook":
      await handleStripeWebhook(req, res);
      return;
    default:
      res.status(404).json({ error: "Not found" });
  }
}

/** Locked legacy constants for unit tests. */
export { TOPUP_MINI_CREDITS, TOPUP_BOOST_CREDITS };