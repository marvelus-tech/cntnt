import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  createTranscribeProvider,
  stubTranscribeProvider,
  TranscribeFailedError,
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

  it("throws when keyed but readAudio is empty", async () => {
    const provider = createTranscribeProvider({
      xaiApiKey: "test-key",
      readAudio: async () => undefined,
    });
    await assert.rejects(
      () =>
        provider({
          takeId: "main",
          wavPath: "/tmp/main_48k.wav",
        }),
      TranscribeFailedError,
    );
  });

  it("parses xAI verbose_json and marks non-stub", async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = mock.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(url), "https://api.x.ai/v1/stt");
        assert.equal(
          (init?.headers as Record<string, string>)?.Authorization,
          "Bearer test-key",
        );
        const body = init?.body;
        assert.ok(body instanceof FormData);
        assert.equal(body.get("language"), "en");
        assert.equal(body.get("model"), "grok-voice-transcribe-2.0");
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
      assert.equal(result.model, "xai-stt");
      assert.deepEqual(result.words.map((w) => w.text), ["real", "transcript"]);
      assert.equal(fetchMock.mock.callCount(), 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("does not use brief words when audio bytes are missing", async () => {
    const provider = createTranscribeProvider({
      xaiApiKey: "test-key",
      readAudio: async () => undefined,
    });
    await assert.rejects(
      () =>
        provider({
          takeId: "main",
          wavPath: "/tmp/main_48k.wav",
          vocabularyHint: "come in for our promo",
        }),
      (e: unknown) =>
        e instanceof TranscribeFailedError && e.code === "xai-stub-no-audio",
    );
  });

  it("parses xAI text-only JSON when words array is omitted", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({
          text: "come in for our promo",
          language: "en",
          duration: 2.1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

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
      assert.deepEqual(result.words.map((w) => w.text), [
        "come",
        "in",
        "for",
        "our",
        "promo",
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("parses xAI words that use text instead of word", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({
          words: [
            { text: "hello", start: 0.1, end: 0.4 },
            { text: "there", start: 0.45, end: 0.8 },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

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
      assert.deepEqual(result.words.map((w) => w.text), ["hello", "there"]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("appends multipart file after other fields", async () => {
    const originalFetch = globalThis.fetch;
    const fieldOrder: string[] = [];
    globalThis.fetch = mock.fn(async (_url, init) => {
      const body = init?.body;
      assert.ok(body instanceof FormData);
      for (const key of body.keys()) {
        fieldOrder.push(key);
      }
      return new Response(
        JSON.stringify({ text: "ok", words: [{ word: "ok", start: 0, end: 0.2 }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => SAMPLE_AUDIO,
      });
      await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        vocabularyHint: "brief hint",
      });
      const fileIdx = fieldOrder.lastIndexOf("file");
      assert.ok(fileIdx >= 0, fieldOrder.join(","));
      assert.ok(
        fieldOrder.slice(0, fileIdx).every((k) => k !== "file"),
        `file must be last, got ${fieldOrder.join(",")}`,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("transcribes from sourceUrl when audio bytes are not loaded", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async (_url, init) => {
      const body = init?.body;
      assert.ok(body instanceof FormData);
      assert.equal(
        body.get("url"),
        "https://example.blob.vercel-storage.com/voice.webm",
      );
      assert.equal(body.get("file"), null);
      return new Response(
        JSON.stringify({
          words: [{ text: "remote", start: 0.1, end: 0.3 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => undefined,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceUrl: "https://example.blob.vercel-storage.com/voice.webm",
      });
      assert.equal(result.stub, false);
      assert.equal(result.words[0]!.text, "remote");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("prefers xAI url STT when sourceUrl is set", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async (_url, init) => {
      const body = init?.body;
      assert.ok(body instanceof FormData);
      assert.equal(body.get("url"), "https://example.blob.vercel-storage.com/voice.webm");
      assert.equal(body.get("file"), null);
      return new Response(
        JSON.stringify({
          text: "come in for our promo",
          words: [{ text: "come", start: 0.1, end: 0.3 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => SAMPLE_AUDIO,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceUrl: "https://example.blob.vercel-storage.com/voice.webm",
      });
      assert.equal(result.stub, false);
      assert.equal(result.words[0]!.text, "come");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("fetches blob and multipart-retries when url= is empty and readAudio has no bytes", async () => {
    const originalFetch = globalThis.fetch;
    let xaiCalls = 0;
    const h264Webm = Buffer.concat([
      WEBM_HEAD,
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);
    const blobUrl = "https://abc.public.blob.vercel-storage.com/voiceover-smoke.webm";

    globalThis.fetch = mock.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.startsWith(blobUrl)) {
        return new Response(h264Webm);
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
          text: "come in for our promo",
          words: [{ text: "come", start: 0.1, end: 0.3 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => undefined,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceFile: "voice/voiceover-smoke.webm",
        sourceMime: "video/webm",
        sourceUrl: blobUrl,
      });
      assert.equal(result.stub, false);
      assert.equal(result.model, "xai-stt");
      assert.equal(xaiCalls, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("logs url attempt before file when sourceUrl is set but url STT is empty", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = mock.fn(async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ text: "", language: "", duration: 25.695 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const h264Webm = Buffer.concat([
      WEBM_HEAD,
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => h264Webm,
      });
      await assert.rejects(
        () =>
          provider({
            takeId: "main",
            wavPath: "/tmp/main_48k.wav",
            sourceFile: "voice/voiceover-smoke.webm",
            sourceMime: "video/webm",
            sourceUrl: "https://example.blob.vercel-storage.com/voice.webm",
          }),
        TranscribeFailedError,
      );
      assert.equal(calls, 3);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("retries with alternate WebM MIME when xAI returns duration but empty text", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = mock.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(
          JSON.stringify({ text: "", language: "", duration: 25.695 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          text: "come in for our promo",
          words: [{ text: "come", start: 0.1, end: 0.3 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

  const h264Webm = Buffer.concat([
      WEBM_HEAD,
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => h264Webm,
      });
      const result = await provider({
        takeId: "main",
        wavPath: "/tmp/main_48k.wav",
        sourceFile: "voice/voiceover-smoke.webm",
        sourceMime: "video/webm",
      });
      assert.equal(result.stub, false);
      assert.equal(calls, 2);
      assert.equal(result.words[0]!.text, "come");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("throws when xAI HTTP fails (fail closed)", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () => new Response("nope", { status: 502 }));

    try {
      const provider = createTranscribeProvider({
        xaiApiKey: "test-key",
        readAudio: async () => SAMPLE_AUDIO,
      });
      await assert.rejects(
        () =>
          provider({
            takeId: "main",
            wavPath: "/tmp/main_48k.wav",
            sourceFile: "voice/voiceover.webm",
          }),
        (e: unknown) =>
          e instanceof TranscribeFailedError && e.code === "xai-stub-fallback",
      );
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