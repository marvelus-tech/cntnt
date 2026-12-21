import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BILLING_SKU_REEL_PACK } from "./billingCatalog.js";
import { checkoutLineItemForSku } from "./billingCheckout.js";

describe("checkoutLineItemForSku", () => {
  it("uses configured price id when present", () => {
    const item = checkoutLineItemForSku(BILLING_SKU_REEL_PACK, {
      STRIPE_PRICE_REEL_PACK: "price_test_reel",
    });
    assert.deepEqual(item, { price: "price_test_reel", quantity: 1 });
  });

  it("falls back to price_data for test checkout", () => {
    const item = checkoutLineItemForSku(BILLING_SKU_REEL_PACK, {});
    assert.equal(item.quantity, 1);
    assert.ok("price_data" in item && item.price_data);
    assert.equal(item.price_data?.unit_amount, 500);
    assert.equal(item.price_data?.currency, "usd");
  });
});