import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  DEFAULT_MODAL_EXTRACT_TIMEOUT_MS,
  extractAudioViaModal,
  modalWebAuthHeaders,
  postModalWebJson,
  resolveModalExtractRetryCount,
  resolveModalExtractTimeoutMs,
  resolveModalExtractTotalBudgetMs,
  resolveModalExtractWebUrl,
} from "./modalClient.js";

describe("extractAudioViaModal", () => {
  it("resolves extract URL from MODAL_EXTRACT_WEB_URL or render_web fallback", () => {
    assert.equal(
      resolveModalExtractWebUrl({
        MODAL_EXTRACT_WEB_URL: "https://example/extract_audio_web",
      }),
      "https://example/extract_audio_web",
    );
    assert.equal(
      resolveModalExtractWebUrl({
        MODAL_RENDER_WEB_URL: "https://host/render_web",
      }),
      "https://host/extract_audio_web",
    );
    assert.equal(
      resolveModalExtractWebUrl({
        MODAL_RENDER_WEB_URL:
          "https://marvelus-tech--cntnt-render-render-web.us-east.modal.run",
      }),
      "https://marvelus-tech--cntnt-render-extract-audio-web.us-east.modal.run",
    );
  });

  it("builds proxy auth headers when MODAL_TOKEN_ID is set", () => {
    const headers = modalWebAuthHeaders({
      MODAL_TOKEN_ID: "wk-test",
      MODAL_TOKEN_SECRET: "ws-secret",
    });
    assert.equal(headers.Authorization, "Bearer wk-test.ws-secret");
    assert.equal(headers["Modal-Key"], "wk-test");
    assert.equal(headers["Modal-Secret"], "ws-secret");
  });

  it("follows Modal 303 redirect with GET to result URL", async () => {
    const wav = Buffer.from("fake-wav");
    const calls: Array<{ url: string; method: string }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async (url, init) => {
      const u = String(url);
      const method = init?.method ?? "GET";
      calls.push({ url: u, method });
      if (!u.includes("__modal_attempt_token")) {
        return new Response(null, {
          status: 303,
          headers: {
            Location: `${u}?__modal_attempt_token=test`,
          },
        });
      }
      return new Response(
        JSON.stringify({
          status: "ready",
          wavB64: wav.toString("base64"),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const out = await extractAudioViaModal(
        Buffer.from("webm-bytes"),
        "voiceover-smoke.webm",
        "main",
        {
          MODAL_TOKEN_ID: "wk-test",
          MODAL_TOKEN_SECRET: "ws-secret",
          MODAL_EXTRACT_WEB_URL: "https://modal/extract_audio_web",
        },
      );
      assert.equal(out.ok, true);
      assert.deepEqual(out.wavBytes, wav);
      assert.equal(calls.length, 2);
      assert.equal(calls[0]!.method, "POST");
      assert.equal(calls[1]!.method, "GET");
      assert.match(calls[1]!.url, /__modal_attempt_token=test/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns HTTP error when redirect loop exhausts", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(null, {
        status: 303,
        headers: { Location: "https://modal/again" },
      }),
    ) as typeof fetch;

    try {
      const res = await postModalWebJson(
        "https://modal/extract_audio_web",
        { jobId: "x" },
        { MODAL_TOKEN_SECRET: "secret" },
      );
      assert.equal(res.status, 303);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("defaults extract timeout to 30s", () => {
    assert.equal(resolveModalExtractTimeoutMs({}), DEFAULT_MODAL_EXTRACT_TIMEOUT_MS);
    assert.equal(
      resolveModalExtractTimeoutMs({ MODAL_EXTRACT_TIMEOUT_MS: "60000" }),
      60_000,
    );
  });

  it("defaults to no Modal extract retries and total budget = per-hop cap", () => {
    assert.equal(resolveModalExtractRetryCount({}), 0);
    assert.equal(
      resolveModalExtractTotalBudgetMs({}),
      DEFAULT_MODAL_EXTRACT_TIMEOUT_MS,
    );
    assert.equal(
      resolveModalExtractTotalBudgetMs({ MODAL_EXTRACT_RETRY: "1" }),
      DEFAULT_MODAL_EXTRACT_TIMEOUT_MS,
    );
  });

  it("does not double wall clock when retry is enabled", async () => {
    let calls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async (_url, init) => {
      calls += 1;
      const signal = init?.signal;
      return new Promise((_resolve, reject) => {
        if (!signal) {
          reject(new Error("expected AbortSignal"));
          return;
        }
        const onAbort = () => {
          reject(signal.reason ?? new Error("aborted"));
        };
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort);
      });
    }) as typeof fetch;

    try {
      const out = await extractAudioViaModal(
        Buffer.from("x"),
        "voice.webm",
        "main",
        {
          MODAL_TOKEN_SECRET: "secret",
          MODAL_EXTRACT_WEB_URL: "https://modal/extract_audio_web",
          MODAL_EXTRACT_TIMEOUT_MS: "2000",
          MODAL_EXTRACT_TOTAL_BUDGET_MS: "5000",
          MODAL_EXTRACT_RETRY: "1",
        },
      );
      assert.equal(out.ok, false);
      assert.match(out.error ?? "", /timed out after 5000ms/);
      assert.equal(calls, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("prefers inputUrl when bytes are missing or exceed inline b64 cap", async () => {
    const wav = Buffer.from("fake-wav");
    let posted: string | undefined;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async (_url, init) => {
      posted = init?.body?.toString();
      return new Response(
        JSON.stringify({
          status: "ready",
          wavB64: wav.toString("base64"),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const big = Buffer.alloc(13 * 1024 * 1024, 1);
      const out = await extractAudioViaModal(
        big,
        "voiceover-smoke.webm",
        "main",
        {
          MODAL_TOKEN_SECRET: "secret",
          MODAL_EXTRACT_WEB_URL: "https://modal/extract_audio_web",
          MODAL_EXTRACT_RETRY: "0",
        },
        { inputUrl: "https://abc.public.blob.vercel-storage.com/voice.webm" },
      );
      assert.equal(out.ok, true);
      assert.ok(posted?.includes("inputUrl"));
      assert.ok(!posted?.includes("inputB64"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("maps postModalWebJson timeout to extract error", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn((_url, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("expected AbortSignal"));
          return;
        }
        if (signal.aborted) {
          reject(signal.reason ?? new Error("aborted"));
          return;
        }
        signal.addEventListener("abort", () => {
          reject(signal.reason ?? new Error("aborted"));
        });
      }),
    ) as typeof fetch;

    try {
      const out = await extractAudioViaModal(
        Buffer.from("x"),
        "voice.webm",
        "main",
        {
          MODAL_TOKEN_SECRET: "secret",
          MODAL_EXTRACT_WEB_URL: "https://modal/extract_audio_web",
          MODAL_EXTRACT_TIMEOUT_MS: "80",
          MODAL_EXTRACT_RETRY: "0",
        },
      );
      assert.equal(out.ok, false);
      assert.match(out.error ?? "", /timed out/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns wav bytes when Modal responds ready", async () => {
    const wav = Buffer.from("fake-wav");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({
          status: "ready",
          wavB64: wav.toString("base64"),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

    try {
      const out = await extractAudioViaModal(
        Buffer.from("webm-bytes"),
        "voiceover-smoke.webm",
        "main",
        {
          MODAL_TOKEN_SECRET: "secret",
          MODAL_EXTRACT_WEB_URL: "https://modal/extract_audio_web",
        },
      );
      assert.equal(out.ok, true);
      assert.deepEqual(out.wavBytes, wav);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});