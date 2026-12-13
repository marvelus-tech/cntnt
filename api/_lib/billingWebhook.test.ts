import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import {
  TOPUP_SKU_BOOST,
  TOPUP_SKU_MINI,
  creditsForTopupSku,
  fulfillCheckoutSession,
  handleStripeWebhookRequest,
  skuFromCheckoutSession,
  stripeCheckoutIdempotencyKey,
  userIdFromCheckoutSession,
} from "./billingRoutes.js";
import { TOPUP_BOOST_CREDITS, TOPUP_MINI_CREDITS } from "./credits.js";

const FIXTURE_MINI = {
  id: "cs_test_mini_abc",
  client_reference_id: "user_fixture_01",
  metadata: { userId: "user_fixture_01", sku: TOPUP_SKU_MINI },
  payment_status: "paid",
  payment_intent: "pi_test_123",
} as const;

const FIXTURE_BOOST = {
  id: "cs_test_boost_xyz",
  client_reference_id: null,
  metadata: { userId: "user_fixture_02", sku: TOPUP_SKU_BOOST },
  payment_status: "paid",
} as const;

describe("handleStripeWebhookRequest", () => {
  it("rejects non-POST", async () => {
    const res = await handleStripeWebhookRequest(
      new Request("https://example.test/api/billing/webhook", { method: "GET" }),
      {} as NodeJS.ProcessEnv,
    );
    assert.equal(res.status, 405);
  });

  it("requires stripe-signature on POST", async () => {
    const res = await handleStripeWebhookRequest(
      new Request("https://example.test/api/billing/webhook", {
        method: "POST",
        body: "{}",
        headers: { "content-type": "application/json" },
      }),
      {
        POSTGRES_URL: "postgres://local/test",
        STRIPE_SECRET_KEY: "sk_test_x",
        STRIPE_WEBHOOK_SECRET: "whsec_test",
      },
    );
    assert.equal(res.status, 400);
    const json = (await res.json()) as { error?: string };
    assert.equal(json.error, "Missing stripe-signature");
  });
});

describe("creditsForTopupSku", () => {
  it("maps locked R33L home SKUs", () => {
    assert.equal(creditsForTopupSku(TOPUP_SKU_MINI), TOPUP_MINI_CREDITS);
    assert.equal(creditsForTopupSku(TOPUP_SKU_BOOST), TOPUP_BOOST_CREDITS);
    assert.equal(creditsForTopupSku("unknown"), null);
  });
});

describe("checkout session parsing", () => {
  it("prefers client_reference_id for user id", () => {
    assert.equal(userIdFromCheckoutSession(FIXTURE_MINI), "user_fixture_01");
  });

  it("falls back to metadata userId", () => {
    assert.equal(userIdFromCheckoutSession(FIXTURE_BOOST), "user_fixture_02");
  });

  it("reads sku from metadata", () => {
    assert.equal(skuFromCheckoutSession(FIXTURE_MINI), TOPUP_SKU_MINI);
    assert.equal(skuFromCheckoutSession(FIXTURE_BOOST), TOPUP_SKU_BOOST);
  });

  it("builds stable stripe idempotency keys", () => {
    assert.equal(
      stripeCheckoutIdempotencyKey("cs_test_1"),
      "stripe:checkout:cs_test_1",
    );
  });
});

describe("fulfillCheckoutSession idempotency", () => {
  it("grants purchase credits with stripe session idempotency key", async () => {
    const calls: unknown[] = [];
    const grantCredits = mock.fn(async (params: unknown) => {
      calls.push(params);
      return {
        ledgerId: "cred_new",
        balanceAfter: 100,
        deltaCredits: 100,
        duplicated: false,
      };
    });

    const first = await fulfillCheckoutSession(
      FIXTURE_MINI,
      {} as NodeJS.ProcessEnv,
      { grantCredits },
    );
    assert.equal(first.fulfilled, true);
    assert.equal(first.result?.duplicated, false);
    assert.equal(calls.length, 1);

    const params = calls[0] as {
      idempotencyKey: string;
      credits: number;
      kind: string;
      metadata: Record<string, unknown>;
    };
    assert.equal(params.idempotencyKey, stripeCheckoutIdempotencyKey(FIXTURE_MINI.id));
    assert.equal(params.credits, TOPUP_MINI_CREDITS);
    assert.equal(params.kind, "purchase");
    assert.equal(params.metadata.sku, TOPUP_SKU_MINI);
    assert.equal(params.metadata.grantScope, "purchased");
    assert.match(String(params.metadata.expiresAt), /^\d{4}-\d{2}-\d{2}T/);

    grantCredits.mock.mockImplementation(async () => ({
      ledgerId: "cred_new",
      balanceAfter: 100,
      deltaCredits: 100,
      duplicated: true,
    }));

    const second = await fulfillCheckoutSession(
      FIXTURE_MINI,
      {} as NodeJS.ProcessEnv,
      { grantCredits },
    );
    assert.equal(second.fulfilled, true);
    assert.equal(second.result?.duplicated, true);
    assert.equal(grantCredits.mock.callCount(), 2);
  });

  it("skips unpaid sessions", async () => {
    const grantCredits = mock.fn();
    const outcome = await fulfillCheckoutSession(
      { ...FIXTURE_MINI, payment_status: "unpaid" },
      {} as NodeJS.ProcessEnv,
      { grantCredits },
    );
    assert.equal(outcome.fulfilled, false);
    assert.equal(outcome.reason, "payment_not_paid");
    assert.equal(grantCredits.mock.callCount(), 0);
  });

  it("requires a valid sku", async () => {
    const grantCredits = mock.fn();
    const outcome = await fulfillCheckoutSession(
      {
        ...FIXTURE_MINI,
        metadata: { userId: "u1", sku: "not_a_sku" },
      },
      {} as NodeJS.ProcessEnv,
      { grantCredits },
    );
    assert.equal(outcome.fulfilled, false);
    assert.equal(outcome.reason, "missing_or_invalid_sku");
  });
});