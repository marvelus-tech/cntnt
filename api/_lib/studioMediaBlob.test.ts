import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import {
  isTrustedStudioBlobUrl,
  resolvePrepareAssetsFromBlob,
} from "./studioMediaBlob.js";

const WEBM_BYTES = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const TRUSTED_BLOB =
  "https://abc.public.blob.vercel-storage.com/studio-uploads/voice.webm";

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

  it("fetches trusted blob URLs into rawBytes", async () => {
    globalThis.fetch = mock.fn(async (url: string | URL | Request) => {
      assert.equal(String(url), TRUSTED_BLOB);
      return new Response(WEBM_BYTES);
    }) as typeof fetch;

    const resolved = await resolvePrepareAssetsFromBlob([
      {
        name: "voiceover.webm",
        mime: "audio/webm",
        blobUrl: TRUSTED_BLOB,
        contentLength: WEBM_BYTES.length,
      },
    ]);

    assert.equal(resolved[0]!.rawBytes?.length, WEBM_BYTES.length);
    assert.equal(resolved[0]!.blobUrl, TRUSTED_BLOB);
  });

  it("decodes inline base64 into rawBytes", async () => {
    const b64 = WEBM_BYTES.toString("base64");
    const resolved = await resolvePrepareAssetsFromBlob([
      { name: "clip.webm", mime: "audio/webm", base64: b64 },
    ]);
    assert.deepEqual(resolved[0]!.rawBytes, WEBM_BYTES);
  });
});