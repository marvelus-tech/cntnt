import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import { createTranscribeProvider } from "../src/reel/transcribe.js";

const BLOB_VOICE =
  "https://abc.public.blob.vercel-storage.com/studio-uploads/voiceover.webm";

describe("prepareHouseReel blob URL assets", () => {
  it("transcribes voice from blob sourceUrl without server rawBytes", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({
          words: [
            { text: "Hook", start: 0.2, end: 0.5 },
            { text: "line", start: 0.55, end: 0.9 },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => undefined,
      });
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover.webm",
              mime: "audio/webm",
              blobUrl: BLOB_VOICE,
              contentLength: 48_000_000,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        { transcribeProvider: provider },
      );

      assert.equal(result.stubPipeline, false);
      assert.equal(result.transcribe[0]!.words[0]!.text, "Hook");
      assert.equal(result.houseProject.sources.voice.length, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("fetches deferred blob bytes when url STT returns empty duration", async () => {
    const originalFetch = globalThis.fetch;
    let xaiCalls = 0;
    const webm = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);
    globalThis.fetch = mock.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.startsWith(BLOB_VOICE)) {
        return new Response(webm);
      }
      xaiCalls += 1;
      if (xaiCalls === 1) {
        return new Response(
          JSON.stringify({ text: "", language: "", duration: 25.695 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          words: [{ text: "real", start: 0.2, end: 0.5 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover.webm",
              mime: "video/webm",
              blobUrl: BLOB_VOICE,
              contentLength: 2048,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        { xaiApiKey: "test-key" },
      );
      assert.equal(result.stubPipeline, false);
      assert.equal(result.transcribe[0]!.model, "xai-stt");
      assert.equal(xaiCalls, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});