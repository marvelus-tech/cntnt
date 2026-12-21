import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BILLING_SKU_CREATOR_MONTHLY,
  BILLING_SKU_REEL_PACK,
  creditsForBillingSku,
  reelsGrantedForSku,
} from "./billingCatalog.js";
import { LEGACY_CREDITS_PER_REEL } from "./reels.js";

describe("billingCatalog", () => {
  it("maps reel packs to wallet credits", () => {
    assert.equal(reelsGrantedForSku(BILLING_SKU_REEL_PACK), 5);
    assert.equal(
      creditsForBillingSku(BILLING_SKU_REEL_PACK),
      5 * LEGACY_CREDITS_PER_REEL,
    );
    assert.equal(reelsGrantedForSku(BILLING_SKU_CREATOR_MONTHLY), 25);
  });
});