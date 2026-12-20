import { describe, expect, it } from "vitest";
import { insufficientCreditsFromResponse } from "../lib/api/parseInsufficientCredits";
import { MEDIA_RENDER_CREDITS } from "../lib/creditsConfig";

describe("media job 402 payloads", () => {
  it("matches POST /api/media/jobs insufficient_credits shape", () => {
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
    expect(err?.code).toBe("insufficient_credits");
    expect(err?.required).toBe(35);
  });
});