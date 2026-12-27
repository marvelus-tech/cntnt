import { describe, expect, it } from "vitest";
import {
  canShowInAppCheckout,
  canShowManageOnWebAccount,
  checkoutPolicyForPlatform,
} from "./mobileBilling";

describe("checkoutPolicyForPlatform", () => {
  it("keeps Stripe on the open web", () => {
    expect(checkoutPolicyForPlatform("web", null)).toBe("web_checkout");
  });

  it("allows US iOS users to manage account on the website", () => {
    expect(checkoutPolicyForPlatform("ios", "USA")).toBe(
      "ios_us_manage_on_web",
    );
  });

  it("hides checkout on non-US iOS and Android", () => {
    expect(checkoutPolicyForPlatform("ios", "AUS")).toBe("native_balance_only");
    expect(checkoutPolicyForPlatform("ios", null)).toBe("native_balance_only");
    expect(checkoutPolicyForPlatform("android", null)).toBe(
      "native_balance_only",
    );
  });
});

describe("checkout affordance helpers", () => {
  it("flags policies correctly", () => {
    expect(canShowInAppCheckout("web_checkout")).toBe(true);
    expect(canShowInAppCheckout("native_balance_only")).toBe(false);
    expect(canShowManageOnWebAccount("ios_us_manage_on_web")).toBe(true);
    expect(canShowManageOnWebAccount("native_balance_only")).toBe(false);
  });
});