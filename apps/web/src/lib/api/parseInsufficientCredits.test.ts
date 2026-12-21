import { describe, expect, it } from "vitest";
import { insufficientCreditsFromResponse } from "./parseInsufficientCredits";

describe("insufficientCreditsFromResponse", () => {
  it("builds export shortfall copy from insufficient_reels 402 payload", () => {
    const err = insufficientCreditsFromResponse(
      402,
      {
        error: "Insufficient reels",
        code: "insufficient_reels",
        balanceReels: 0,
        requiredReels: 2,
        buyUrl: "/settings/billing",
      },
      1,
    );
    expect(err).not.toBeNull();
    expect(err!.balance).toBe(0);
    expect(err!.required).toBe(2);
    expect(err!.apiMessage).toContain("0 reels");
    expect(err!.apiMessage).toContain("2 reels");
  });
});