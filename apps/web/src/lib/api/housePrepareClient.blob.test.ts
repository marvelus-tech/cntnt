import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetStudioUploadPrefixCache } from "./studioBlobUpload";
import { prepareHouseReelViaApi } from "./housePrepareClient";

vi.mock("@vercel/blob/client", () => ({
  upload: vi.fn(async () => ({
    url: "https://test.public.blob.vercel-storage.com/studio-clip.mov",
  })),
}));

describe("prepareHouseReelViaApi blob prepare body", () => {
  const originalFetch = globalThis.fetch;
  let prepareBody: string | undefined;

  beforeEach(() => {
    resetStudioUploadPrefixCache();
    prepareBody = undefined;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("uses blobUrl without base64 for a 14.8 MiB video and keeps JSON under 1 MB", async () => {
    const size = Math.floor(14.8 * 1024 * 1024);
    const bytes = new Uint8Array(size);
    const file = new File([bytes], "big-clip.mov", { type: "video/quicktime" });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/session")) {
        return new Response(JSON.stringify({ authenticated: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/api/media/studio/upload") && !init?.body) {
        return new Response(JSON.stringify({ prefix: "studio-uploads/u1/" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/api/media/house/prepare")) {
        prepareBody = init?.body as string;
        return new Response(
          JSON.stringify({
            houseProject: {},
            cutList: [],
            recipe: {
              schemaVersion: "1.0.0",
              title: "t",
              exportPreset: "instagram_reel_1080x1920",
              fps: 30,
              durationSec: 8,
              width: 1080,
              height: 1920,
              textLayers: [],
              audio: { preset: "reel_hook_v1" },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    await prepareHouseReelViaApi([file]);

    expect(prepareBody).toBeDefined();
    expect(prepareBody!.length).toBeLessThan(1_000_000);
    const parsed = JSON.parse(prepareBody!) as {
      assets: Array<{ base64?: string; blobUrl?: string }>;
    };
    expect(parsed.assets[0]?.blobUrl).toMatch(/blob\.vercel-storage\.com/);
    expect(parsed.assets[0]?.base64).toBeUndefined();
  });

  it("throws analyzeBlocked with API error text on HTTP 422", async () => {
    const file = new File([new Uint8Array(128)], "voice.wav", {
      type: "audio/wav",
    });
    const apiError =
      "Could not transcribe your voice. Try re-recording or upload again.";

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/auth/session")) {
        return new Response(JSON.stringify({ authenticated: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/api/media/house/prepare")) {
        return new Response(
          JSON.stringify({ error: apiError, analyzeBlocked: true }),
          { status: 422, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    await expect(prepareHouseReelViaApi([file])).rejects.toMatchObject({
      message: apiError,
      analyzeBlocked: true,
      status: 422,
    });
  });
});