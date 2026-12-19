import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import type { TranscribeProvider } from "../src/reel/transcribe.js";

const WEBM_HEAD = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);

const fixtureProvider: TranscribeProvider = async (req) => ({
  takeId: req.takeId,
  model: "test-fixture",
  language: "en",
  stub: false,
  words: [
    { text: "Hello", start: 0.2, end: 0.5 },
    { text: "world", start: 0.55, end: 0.9 },
  ],
});

describe("prepareHouseReel voiceover classification", () => {
  it("keeps voiceover-*.webm as voice when mime is generic (not video/webm)", async () => {
    const result = await prepareHouseReel(
      {
        assets: [
          {
            name: "ScreenRecording.webm",
            mime: "video/webm",
            rawBytes: WEBM_HEAD,
          },
          {
            name: "voiceover-1734510000.webm",
            mime: "application/octet-stream",
            rawBytes: WEBM_HEAD,
          },
        ],
        brand: { name: "Acme", handle: "@acme" },
      },
      { transcribeProvider: fixtureProvider, tryFfmpegExtract: false },
    );

    assert.equal(result.houseProject.sources.voice.length, 1);
    assert.match(result.houseProject.sources.voice[0]!.file, /voiceover/);
    assert.equal(result.houseProject.sources.clips.length, 1);
    assert.match(result.houseProject.sources.clips[0]!.file, /ScreenRecording/);
    assert.equal(result.ingest[0]!.role, "clip");
    assert.equal(result.ingest[1]!.role, "voice");
  });

  it("passes blobUrl as sourceUrl to transcribe for xAI url STT", async () => {
    let seenSourceUrl: string | undefined;
    const urlProvider: TranscribeProvider = async (req) => {
      seenSourceUrl = req.sourceUrl;
      return {
        takeId: req.takeId,
        model: "test-url",
        language: "en",
        stub: false,
        words: [{ text: "ok", start: 0.1, end: 0.2 }],
      };
    };
    const blob =
      "https://abc.public.blob.vercel-storage.com/studio/voiceover-smoke.webm";

    await prepareHouseReel(
      {
        assets: [
          {
            name: "voiceover-smoke.webm",
            mime: "audio/webm",
            blobUrl: blob,
            rawBytes: WEBM_HEAD,
          },
        ],
        brand: { name: "Acme", handle: "@acme" },
      },
      { transcribeProvider: urlProvider, tryFfmpegExtract: false },
    );

    assert.equal(seenSourceUrl, blob);
  });

  it("classifies voiceover-smoke.webm as voice (not screen webm clip)", async () => {
    const result = await prepareHouseReel(
      {
        assets: [
          {
            name: "ScreenRecording.webm",
            mime: "video/webm",
            rawBytes: WEBM_HEAD,
          },
          {
            name: "voiceover-smoke.webm",
            mime: "application/octet-stream",
            rawBytes: WEBM_HEAD,
          },
        ],
        brand: { name: "Acme", handle: "@acme" },
      },
      { transcribeProvider: fixtureProvider, tryFfmpegExtract: false },
    );
    assert.equal(result.houseProject.sources.voice.length, 1);
    assert.match(result.houseProject.sources.voice[0]!.file, /voiceover-smoke/);
  });

  it("transcribes from source path when ffmpeg leaves only container bytes", async () => {
    let sawBytes = false;
    const spyProvider: TranscribeProvider = async (req) => {
      const provider = (await import("../src/reel/transcribe.js")).createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async (r) => {
          if (r.wavPath === "/tmp/main_48k.wav" && r.sourceFile?.includes("voiceover")) {
            sawBytes = true;
            return WEBM_HEAD;
          }
          return undefined;
        },
      });
      return provider(req);
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ words: [{ word: "smoke", start: 0.2, end: 0.5 }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover-smoke.webm",
              mime: "audio/webm",
              rawBytes: WEBM_HEAD,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        { transcribeProvider: spyProvider, tryFfmpegExtract: false },
      );
      assert.equal(sawBytes, true);
      assert.equal(result.stubPipeline, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("ends with stubPipeline false when ingest has WebM voice bytes and xAI succeeds", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          words: [{ word: "Hook", start: 0.2, end: 0.5 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    try {
      const result = await prepareHouseReel(
        {
          assets: [
            {
              name: "voiceover-take.webm",
              mime: "audio/webm",
              rawBytes: WEBM_HEAD,
            },
          ],
          brand: { name: "Acme", handle: "@acme" },
        },
        { tryFfmpegExtract: false, xaiApiKey: "test-key" },
      );
      assert.equal(result.stubPipeline, false);
      assert.equal(result.transcribe[0]!.model, "xai-stt");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});