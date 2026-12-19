import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  extractAudioViaModal,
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