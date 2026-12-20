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
      message: "Analysis timed out. Try again.",
    });

    globalThis.fetch = original;
  });

  it("maps HTTP 413 to a friendly payload message", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({}), {
        status: 413,
        headers: { "content-type": "application/json" },
      });

    const file = new File([new Uint8Array([1, 2, 3])], "clip.mp4", {
      type: "video/mp4",
    });

    await expect(prepareHouseReelViaApi([file])).rejects.toMatchObject({
      message:
        "That upload is too large to send in one request. Sign in so Studio can stream your clip, or use a smaller file.",
      status: 413,
    });

    globalThis.fetch = original;
  });
});