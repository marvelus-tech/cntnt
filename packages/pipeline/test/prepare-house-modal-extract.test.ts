import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";

const WEBM_HEAD = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const H264_WEBM = Buffer.concat([
  WEBM_HEAD,
  Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
]);

function tinyWav(): Buffer {
  const buf = Buffer.alloc(44);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(32000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(0, 40);
  return buf;
}

describe("prepareHouseReel Modal audio extract", () => {
  it("transcribes from Modal WAV when ffmpeg is off and raw H264 WebM STT is empty", async () => {
    const originalFetch = globalThis.fetch;
    const modalWav = tinyWav();
    let modalCalls = 0;
    globalThis.fetch = async (_url, init) => {
      const body = init?.body;
      if (body instanceof FormData) {
        const file = body.get("file");
        if (file instanceof Blob && file.type === "audio/wav") {
          return new Response(
            JSON.stringify({
              words: [
                { word: "come", start: 0.1, end: 0.3 },
                { word: "in", start: 0.35, end: 0.5 },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ text: "", language: "", duration: 25.695 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    };

    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover-smoke.webm",
              mime: "video/webm",
              rawBytes: H264_WEBM,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
          vocabularyHint: "come in for our promo",
        },
        {
          tryFfmpegExtract: false,
          xaiApiKey: "test-key",
          modalAudioExtract: async () => {
            modalCalls += 1;
            return modalWav;
          },
        },
      );

      assert.equal(modalCalls, 1);
      assert.equal(result.stubPipeline, false);
      assert.equal(result.transcribe[0]!.model, "xai-stt");
      assert.equal(result.houseProject.sources.voice[0]!.extractStatus, "ready");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("invokes Modal when voice is blob-only (Studio direct upload) without rawBytes", async () => {
    const originalFetch = globalThis.fetch;
    const blobVoice =
      "https://abc.public.blob.vercel-storage.com/studio/voiceover-smoke.webm";
    const modalWav = tinyWav();
    let modalCalls = 0;
    let blobFetches = 0;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.startsWith(blobVoice) && !init?.body) {
        blobFetches += 1;
        return new Response(H264_WEBM);
      }
      const body = init?.body;
      if (body instanceof FormData) {
        const file = body.get("file");
        if (file instanceof Blob && file.type === "audio/wav") {
          return new Response(
            JSON.stringify({
              words: [{ word: "smoke", start: 0.1, end: 0.4 }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ text: "", language: "", duration: 25.695 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    };

    const logs: string[] = [];
    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover-smoke.webm",
              mime: "video/webm",
              blobUrl: blobVoice,
              contentLength: H264_WEBM.length,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        {
          tryFfmpegExtract: false,
          xaiApiKey: "test-key",
          logModalExtract: (m) => logs.push(m),
          modalAudioExtract: async (input) => {
            modalCalls += 1;
            assert.equal(input.inputUrl, blobVoice);
            assert.ok(input.inputBytes.length > 0);
            return modalWav;
          },
        },
      );

      assert.equal(modalCalls, 1);
      assert.equal(blobFetches, 1);
      assert.ok(
        logs.some(
          (l) =>
            l.includes("attempting source=blobBytes") ||
            l.includes("attempting Modal fallback"),
        ),
      );
      assert.equal(result.stubPipeline, false);
      assert.equal(result.houseProject.sources.voice[0]!.extractStatus, "ready");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("does not call Modal twice when blob-only extract fails then bytes load", async () => {
    const originalFetch = globalThis.fetch;
    const blobVoice =
      "https://abc.public.blob.vercel-storage.com/studio/voiceover-smoke.webm";
    let modalCalls = 0;
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.startsWith(blobVoice) && !init?.body) {
        return new Response(H264_WEBM);
      }
      const body = init?.body;
      if (body instanceof FormData) {
        return new Response(
          JSON.stringify({
            words: [{ word: "ok", start: 0.1, end: 0.3 }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    };

    const logs: string[] = [];
    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover-smoke.webm",
              mime: "video/webm",
              blobUrl: blobVoice,
              contentLength: H264_WEBM.length,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        {
          tryFfmpegExtract: false,
          xaiApiKey: "test-key",
          logModalExtract: (m) => logs.push(m),
          modalAudioExtract: async () => {
            modalCalls += 1;
            return undefined;
          },
        },
      );

      assert.equal(modalCalls, 1);
      assert.equal(result.stubPipeline, false);
      assert.equal(result.transcribe[0]!.model, "xai-stt");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});