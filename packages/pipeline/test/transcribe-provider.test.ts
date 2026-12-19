import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  createTranscribeProvider,
  stubTranscribeProvider,
} from "../src/reel/transcribe.js";

const WEBM_HEAD = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
const SAMPLE_AUDIO = Buffer.concat([WEBM_HEAD, Buffer.alloc(64)]);

describe("createTranscribeProvider", () => {
  it("uses deterministic stub when xAI key is missing", async () => {
    const provider = createTranscribeProvider({
      readAudio: async () => SAMPLE_AUDIO,
    });
    const result = await provider({
      takeId: "main",
      wavPath: "/tmp/main_48k.wav",
      sourceFile: "voice/voiceover.webm",
    });
    assert.equal(result.model, "stub-medium.en");
    assert.equal(result.stub, true);
    assert.ok(result.words.length >= 3);
  });

  it("returns xai-stub-no-audio when keyed but readAudio is empty", async () => {
    const provider = createTranscribeProvider({
      xaiApiKey: "test-key",
      readAudio: async () => undefined,
    });
    const result = await provider({
      takeId: "main",
      wavPath: "/tmp/main_48k.wav",
    });
    assert.equal(result.stub, true);
    assert.equal(result.model, "xai-stub-no-audio");
  });

  it("parses xAI verbose_json and marks non-stub", async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = mock.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(url), "https://api.x.ai/v1/audio/transcriptions");
        assert.equal(
          (init?.headers as Record<string, string>)?.Authorization,
          "Bearer test-key",
        );
        const body = init?.body;
        assert.ok(body instanceof FormData);
        const file = body.get("file");
        assert.ok(file instanceof Blob);
        assert.equal(file.type, "audio/webm");
        return new Response(
          JSON.stringify({
            words: [
              { word: "real", start: 0.1, end: 0.4 },
              { word: "transcript", start: 0.45, end: 0.95 },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    );
    globalThis.fetch = fetchMock as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => SAMPLE_AUDIO,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceFile: "voice/voiceover.webm",
      });
      assert.equal(result.stub, false);
      assert.equal(result.model, "xai-whisper-large-v3");
      assert.deepEqual(result.words.map((w) => w.text), ["real", "transcript"]);
      assert.equal(fetchMock.mock.callCount(), 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("falls back to stub when xAI HTTP fails", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () => new Response("nope", { status: 502 }));

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => SAMPLE_AUDIO,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceFile: "voice/voiceover.webm",
      });
      assert.equal(result.stub, true);
      assert.equal(result.model, "xai-stub-fallback");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("stubTranscribeProvider returns the known demo phrase", async () => {
    const result = await stubTranscribeProvider({
      takeId: "main",
      wavPath: "/tmp/main_48k.wav",
    });
    assert.deepEqual(
      result.words.map((w) => w.text).join(" "),
      "AI isn't gonna",
    );
  });
});