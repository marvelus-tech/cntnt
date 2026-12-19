import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import {
  isTrustedStudioBlobUrl,
  resolvePrepareAssetsFromBlob,
} from "./studioMediaBlob.js";

const WEBM_BYTES = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const TRUSTED_BLOB =
  "https://abc.public.blob.vercel-storage.com/studio-uploads/voice.webm";
const TRUSTED_BROLL =
  "https://abc.public.blob.vercel-storage.com/studio-uploads/broll.mov";

describe("isTrustedStudioBlobUrl", () => {
  it("accepts public vercel blob hosts", () => {
    assert.equal(
      isTrustedStudioBlobUrl(
        "https://abc123.public.blob.vercel-storage.com/studio-uploads/x/clip.mov",
      ),
      true,
    );
  });

  it("rejects arbitrary URLs", () => {
    assert.equal(isTrustedStudioBlobUrl("https://evil.example/clip.mov"), false);
  });
});

describe("resolvePrepareAssetsFromBlob", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("passes through blob URLs without downloading body bytes", async () => {
    globalThis.fetch = mock.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(url), TRUSTED_BLOB);
        assert.equal(init?.method ?? "GET", "HEAD");
        return new Response(null, {
          status: 200,
          headers: { "content-length": String(WEBM_BYTES.length) },
        });
      },
    ) as typeof fetch;

    const resolved = await resolvePrepareAssetsFromBlob([
      {
        name: "voiceover.webm",
        mime: "audio/webm",
        blobUrl: TRUSTED_BLOB,
        contentLength: WEBM_BYTES.length,
      },
    ]);

    assert.equal(resolved[0]!.rawBytes, undefined);
    assert.equal(resolved[0]!.blobUrl, TRUSTED_BLOB);
    assert.equal((globalThis.fetch as ReturnType<typeof mock.fn>).mock.callCount(), 1);
  });

  it("HEAD-validates b-roll blob URLs without rawBytes", async () => {
    globalThis.fetch = mock.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(url), TRUSTED_BROLL);
        assert.equal(init?.method ?? "GET", "HEAD");
        return new Response(null, {
          status: 200,
          headers: { "content-length": "52428800" },
        });
      },
    ) as typeof fetch;

    const resolved = await resolvePrepareAssetsFromBlob([
      {
        name: "broll-sky.mov",
        mime: "video/quicktime",
        blobUrl: TRUSTED_BROLL,
        contentLength: 52_428_800,
      },
    ]);

    assert.equal(resolved[0]!.rawBytes, undefined);
    assert.equal(resolved[0]!.blobUrl, TRUSTED_BROLL);
  });

  it("decodes inline base64 into rawBytes", async () => {
    const b64 = WEBM_BYTES.toString("base64");
    const resolved = await resolvePrepareAssetsFromBlob([
      { name: "clip.webm", mime: "audio/webm", base64: b64 },
    ]);
    assert.deepEqual(resolved[0]!.rawBytes, WEBM_BYTES);
  });
});