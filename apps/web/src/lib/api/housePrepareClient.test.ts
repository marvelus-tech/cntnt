import { describe, expect, it } from "vitest";
import { prepareHouseReelViaApi } from "./housePrepareClient";

describe("prepareHouseReelViaApi HTTP errors", () => {
  it("maps HTML 504 bodies to a friendly timeout message", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response("An error occurred with this application.", {
        status: 504,
        headers: { "content-type": "text/html; charset=utf-8" },
      });

    const file = new File([new Uint8Array([1, 2, 3])], "clip.mp4", {
      type: "video/mp4",
    });

    await expect(prepareHouseReelViaApi([file])).rejects.toMatchObject({
      message: "Analysis timed out — try again.",
    });

    globalThis.fetch = original;
  });
});