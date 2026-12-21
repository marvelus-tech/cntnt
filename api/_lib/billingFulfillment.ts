import type Stripe from "stripe";
import {
  BILLING_SKU_CREATOR_MONTHLY,
  type BillingSku,
  catalogForSku,
  creditsForBillingSku,
  isBillingSku,
  reelsGrantedForSku,
} from "./billingCatalog.js";
import {
  grantCredits,
  purchasedTopupMetadata,
  subscriptionGrantMetadata,
  type GrantCreditsParams,
} from "./credits.js";
import { upsertCreatorSubscription } from "./billingSubscriptions.js";
import { upsertUser } from "./users.js";

export function stripeCheckoutIdempotencyKey(sessionId: string): string {
  return `stripe:checkout:${sessionId}`;
}

export function stripeInvoiceIdempotencyKey(invoiceId: string): string {
  return `stripe:invoice:${invoiceId}`;
}

export interface CheckoutSessionLike {
  id: string;
  client_reference_id?: string | null;
  metadata?: Stripe.Metadata | null;
  payment_status?: string | null;
  payment_intent?: string | Stripe.PaymentIntent | null;
  customer_details?: Stripe.Checkout.Session.CustomerDetails | null;
  mode?: Stripe.Checkout.Session.Mode | null;
  subscription?: string | Stripe.Subscription | null;
  customer?: string | Stripe.Customer | null;
}

export function userIdFromCheckoutSession(session: CheckoutSessionLike): string | null {
  const ref = session.client_reference_id?.trim();
  if (ref) return ref;
  const meta = session.metadata?.userId?.trim();
  return meta || null;
}

export function skuFromCheckoutSession(session: CheckoutSessionLike): BillingSku | null {
  const sku = session.metadata?.sku?.trim();
  return sku && isBillingSku(sku) ? sku : null;
}

export function paymentIntentIdFromSession(
  session: CheckoutSessionLike,
): string | undefined {
  const pi = session.payment_intent;
  if (!pi) return undefined;
  return typeof pi === "string" ? pi : pi.id;
}

export function subscriptionIdFromSession(
  session: CheckoutSessionLike,
): string | undefined {
  const sub = session.subscription;
  if (!sub) return undefined;
  return typeof sub === "string" ? sub : sub.id;
}

export async function syncCreatorSubscriptionFromStripe(
  stripe: Stripe,
  subscriptionId: string,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const periodEnd = sub.current_period_end
    ? new Date(sub.current_period_end * 1000)
    : null;
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;

  await upsertCreatorSubscription(
    {
      userId,
      stripeSubscriptionId: sub.id,
      stripeCustomerId: customerId,
      status: sub.status,
      currentPeriodEnd: periodEnd,
    },
    env,
  );
}

export interface FulfillCheckoutDeps {
  grantCredits: typeof grantCredits;
}

const defaultFulfillDeps: FulfillCheckoutDeps = { grantCredits };

export async function fulfillCheckoutSession(
  session: CheckoutSessionLike,
  env: NodeJS.ProcessEnv = process.env,
  deps: FulfillCheckoutDeps = defaultFulfillDeps,
): Promise<{
  fulfilled: boolean;
  reason?: string;
  result?: Awaited<ReturnType<typeof grantCredits>>;
}> {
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

  const def = catalogForSku(sku);
  if (def.checkoutMode === "subscription") {
    return { fulfilled: true, reason: "subscription_deferred_to_invoice" };
  }

  const credits = creditsForBillingSku(sku);
  if (credits == null || credits <= 0) {
    return { fulfilled: false, reason: "missing_or_invalid_sku" };
  }

  const email = session.customer_details?.email ?? undefined;
  await upsertUser(userId, email, env);

  const reelsGranted = reelsGrantedForSku(sku);
  const metadata: Record<string, unknown> = {
    sku,
    source: "stripe_checkout",
    reelsGranted,
    maxCleanExportSec: def.maxCleanExportSec,
    ...purchasedTopupMetadata(),
  };

  const result = await deps.grantCredits(
    {
      userId,
      credits,
      kind: "purchase",
      idempotencyKey: stripeCheckoutIdempotencyKey(session.id),
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: paymentIntentIdFromSession(session),
      metadata,
    },
    env,
  );

  return { fulfilled: true, result };
}

export async function fulfillPaidInvoice(
  invoice: Stripe.Invoice,
  env: NodeJS.ProcessEnv = process.env,
  deps: FulfillCheckoutDeps = defaultFulfillDeps,
  stripe?: Stripe,
): Promise<{ fulfilled: boolean; reason?: string }> {
  if (invoice.status !== "paid") {
    return { fulfilled: false, reason: "invoice_not_paid" };
  }

  const subscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id;
  if (!subscriptionId) {
    return { fulfilled: false, reason: "not_subscription_invoice" };
  }

  let sku: BillingSku = BILLING_SKU_CREATOR_MONTHLY;
  let userId = invoice.metadata?.userId?.trim();

  if ((!userId || !invoice.metadata?.sku) && stripe && subscriptionId) {
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    if (!userId) userId = sub.metadata?.userId?.trim();
    const subSku = sub.metadata?.sku?.trim();
    if (subSku && isBillingSku(subSku)) sku = subSku;
  } else {
    const skuMeta = invoice.metadata?.sku?.trim();
    if (skuMeta && isBillingSku(skuMeta)) sku = skuMeta;
  }

  if (sku !== BILLING_SKU_CREATOR_MONTHLY) {
    return { fulfilled: false, reason: "unsupported_subscription_sku" };
  }

  if (!userId) {
    return { fulfilled: false, reason: "missing_user_id" };
  }

  const credits = creditsForBillingSku(sku);
  if (!credits) {
    return { fulfilled: false, reason: "missing_credits" };
  }

  const def = catalogForSku(sku);
  const periodEnd = invoice.lines?.data[0]?.period?.end;
  const periodEndDate =
    typeof periodEnd === "number" ? new Date(periodEnd * 1000) : new Date();

  await upsertUser(userId, invoice.customer_email ?? undefined, env);

  const grantParams: GrantCreditsParams = {
    userId,
    credits,
    kind: "grant",
    idempotencyKey: stripeInvoiceIdempotencyKey(invoice.id),
    stripePaymentIntentId:
      typeof invoice.payment_intent === "string"
        ? invoice.payment_intent
        : invoice.payment_intent?.id,
    metadata: {
      sku,
      source: "stripe_invoice",
      reelsGranted: reelsGrantedForSku(sku),
      maxCleanExportSec: def.maxCleanExportSec,
      ...subscriptionGrantMetadata(periodEndDate, {
        sku,
        credits,
      }),
    },
  };

  await deps.grantCredits(grantParams, env);
  return { fulfilled: true };
}