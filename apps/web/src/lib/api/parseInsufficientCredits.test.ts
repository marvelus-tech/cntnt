import { describe, expect, it } from "vitest";
import { MEDIA_RENDER_CREDITS } from "../creditsConfig";
import { insufficientCreditsFromResponse } from "./parseInsufficientCredits";

describe("insufficientCreditsFromResponse", () => {
  it("builds export shortfall copy from 402 payload", () => {
    const err = insufficientCreditsFromResponse(
      402,
      {
        error: "Insufficient credits",
        code: "insufficient_credits",
        balance: 30,
        required: 35,
        buyUrl: "/settings/billing",
      },
      MEDIA_RENDER_CREDITS,
    );
    expect(err).not.toBeNull();
    expect(err!.balance).toBe(30);
    expect(err!.required).toBe(35);
    expect(err!.apiMessage).toContain("30");
    expect(err!.apiMessage).toContain("35");
  });
});