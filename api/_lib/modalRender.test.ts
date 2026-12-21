import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  resolveModalPreviewWebUrl,
  resolveModalRenderTimeoutMs,
  transcodePreviewClipViaModal,
  triggerModalRender,
} from "./modalClient.js";

describe("triggerModalRender", () => {
  it("returns structured failure on Modal HTTP 500 without throwing", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(JSON.stringify({ error: "import house_export_qa" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    ) as typeof fetch;

    try {
      const out = await triggerModalRender(
        "mj_test",
        JSON.stringify({
          schemaVersion: "1.0.0",
          title: "t",
          durationSec: 8,
          fps: 30,
          houseProject: { sources: { clips: [] } },
        }),
        {
          MODAL_TOKEN_ID: "wk",
          MODAL_TOKEN_SECRET: "ws",
          MODAL_RENDER_WEB_URL: "https://modal.example/render_web",
        },
      );
      assert.equal(out.ok, false);
      assert.match(out.hint ?? "", /HTTP 500/);
      assert.match(out.hint ?? "", /house_export_qa/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("POSTs recipe object payload to render_web", async () => {
    const originalFetch = globalThis.fetch;
    let postedBody = "";
    globalThis.fetch = mock.fn(async (_url, init) => {
      postedBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          status: "succeeded",
          outputMp4Url: "https://blob.example/out.mp4",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const recipe = {
        schemaVersion: "1.0.0",
        title: "Export",
        durationSec: 12,
        houseProject: { id: "hp_1" },
      };
      const out = await triggerModalRender(
        "mj_payload",
        JSON.stringify(recipe),
        {
          MODAL_TOKEN_ID: "wk",
          MODAL_TOKEN_SECRET: "ws",
          MODAL_RENDER_WEB_URL: "https://modal.example/render_web",
        },
      );
      assert.equal(out.ok, true);
      const parsed = JSON.parse(postedBody) as {
        jobId: string;
        recipe: { title: string };
      };
      assert.equal(parsed.jobId, "mj_payload");
      assert.equal(parsed.recipe.title, "Export");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns outputMp4Base64 when Modal omits blob URL", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({
          status: "succeeded",
          outputMp4Base64: "AAAA",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

    try {
      const out = await triggerModalRender("mj_b64", "{}", {
        MODAL_TOKEN_ID: "wk",
        MODAL_TOKEN_SECRET: "ws",
        MODAL_RENDER_WEB_URL: "https://modal.example/render_web",
      });
      assert.equal(out.ok, true);
      assert.equal(out.outputMp4Base64, "AAAA");
      assert.equal(out.outputMp4Url, undefined);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("modal render env helpers", () => {
  it("defaults render timeout to 240s", () => {
    assert.equal(resolveModalRenderTimeoutMs({}), 240_000);
  });

  it("resolves preview_clip_web from render_web URL", () => {
    assert.equal(
      resolveModalPreviewWebUrl({
        MODAL_RENDER_WEB_URL: "https://host/render_web",
      }),
      "https://host/preview_clip_web",
    );
  });

  it("resolves preview from Modal v16 render-web hostname", () => {
    assert.equal(
      resolveModalPreviewWebUrl({
        MODAL_RENDER_WEB_URL:
          "https://marvelus-tech--cntnt-render-web.us-east.modal.run",
      }),
      "https://marvelus-tech--cntnt-preview-clip-web.us-east.modal.run",
    );
  });

  it("resolves preview from Modal v17 render-web hostname (cntnt-render app)", () => {
    assert.equal(
      resolveModalPreviewWebUrl({
        MODAL_RENDER_WEB_URL:
          "https://marvelus-tech--cntnt-render-render-web.us-east.modal.run",
      }),
      "https://marvelus-tech--cntnt-render-preview-clip-web.us-east.modal.run",
    );
  });

  it("honors MODAL_PREVIEW_WEB_URL override", () => {
    assert.equal(
      resolveModalPreviewWebUrl({
        MODAL_PREVIEW_WEB_URL: "https://custom/preview_clip_web",
        MODAL_RENDER_WEB_URL: "https://host/render_web",
      }),
      "https://custom/preview_clip_web",
    );
  });

  it("derives preview from probe-media-web when render URL unset", () => {
    assert.equal(
      resolveModalPreviewWebUrl({
        MODAL_PROBE_WEB_URL:
          "https://marvelus-tech--cntnt-render-probe-media-web.us-east.modal.run",
      }),
      "https://marvelus-tech--cntnt-render-preview-clip-web.us-east.modal.run",
    );
  });

  it("accepts previewMp4Base64 from Modal preview endpoint", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () =>
      new Response(
        JSON.stringify({ status: "ready", previewMp4Base64: "YmJiYg==" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    ) as typeof fetch;

    try {
      const out = await transcodePreviewClipViaModal(
        "https://x.blob.vercel-storage.com/studio/in.mov",
        "in.mov",
        {
          MODAL_TOKEN_SECRET: "ws",
          MODAL_PREVIEW_WEB_URL: "https://modal.example/preview_clip_web",
        },
      );
      assert.equal(out.ok, true);
      assert.equal(out.previewMp4Base64, "YmJiYg==");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});