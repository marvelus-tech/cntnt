import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_EXPORT_SECONDS,
  MAX_STUDIO_DOCUMENT_BYTES,
  MAX_STUDIO_INLINE_BYTES,
  MAX_STUDIO_PREPARE_JSON_CHARS,
  MAX_STUDIO_SERVER_INLINE_BASE64_BYTES,
  MAX_STUDIO_MEDIA_BYTES,
  MAX_STUDIO_MEDIA_TOTAL_BYTES,
  TARGET_REEL_SECONDS,
} from "../src/studioLimits.js";
import { MAX_INGEST_BYTES } from "../src/ingest.js";

describe("studio limits", () => {
  it("keeps document ingest aligned with studio document cap", () => {
    assert.equal(MAX_INGEST_BYTES, MAX_STUDIO_DOCUMENT_BYTES);
    assert.equal(MAX_STUDIO_DOCUMENT_BYTES, 10 * 1024 * 1024);
  });

  it("exposes MVP media caps", () => {
    assert.equal(MAX_STUDIO_MEDIA_BYTES, 100 * 1024 * 1024);
    assert.equal(MAX_STUDIO_MEDIA_TOTAL_BYTES, 250 * 1024 * 1024);
    assert.equal(MAX_STUDIO_INLINE_BYTES, 15 * 1024 * 1024);
    assert.equal(MAX_STUDIO_SERVER_INLINE_BASE64_BYTES, 3 * 1024 * 1024);
    assert.equal(MAX_STUDIO_PREPARE_JSON_CHARS, 1_000_000);
  });

  it("sets default export target to 60 seconds", () => {
    assert.equal(TARGET_REEL_SECONDS, 60);
    assert.equal(MAX_EXPORT_SECONDS, TARGET_REEL_SECONDS);
  });
});