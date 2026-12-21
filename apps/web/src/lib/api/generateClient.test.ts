import { describe, expect, it, vi, afterEach } from "vitest";
import { InsufficientCreditsError } from "./insufficientCredits";

describe("generateViaApi insufficient credits", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws InsufficientCreditsError with API payload fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 402,
        json: async () => ({
          error: "Insufficient credits",
          code: "insufficient_credits",
          balance: 3,
          required: 12,
          buyUrl: "/settings/billing",
        }),
      }),
    );

    const { generateViaApi } = await import("./generateClient");
    const pack = { id: "test" } as Parameters<typeof generateViaApi>[2];

    let err: unknown;
    try {
      await generateViaApi([], "brief", pack);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(InsufficientCreditsError);
    expect(err).toMatchObject({
      balance: 3,
      required: 12,
      buyUrl: "/settings/billing",
      apiMessage: "You have 3 credits; this export needs 12.",
    });
  });
});