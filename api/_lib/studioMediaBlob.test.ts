import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTrustedStudioBlobUrl } from "./studioMediaBlob.js";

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