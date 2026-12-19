import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  extractAudioViaModal,
  modalWebAuthHeaders,
  postModalWebJson,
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