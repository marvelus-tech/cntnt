import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeXaiSttResponse } from "../src/reel/transcribe.js";

describe("normalizeXaiSttResponse", () => {
  it("unwraps data envelope", () => {
    const norm = normalizeXaiSttResponse({
      data: { text: "hello world", words: [{ text: "hello", start: 0, end: 0.2 }] },
    });
    assert.equal(norm.text, "hello world");
    assert.equal(norm.words?.length, 1);
  });

  it("merges multichannel words", () => {
    const norm = normalizeXaiSttResponse({
      channels: [
        { words: [{ text: "left", start: 0, end: 0.3 }] },
        { words: [{ text: "right", start: 0.3, end: 0.6 }] },
      ],
    });
    assert.deepEqual(
      norm.words?.map((w) => w.text),
      ["left", "right"],
    );
  });

  it("uses transcript alias for text", () => {
    const norm = normalizeXaiSttResponse({ transcript: "promo line" });
    assert.equal(norm.text, "promo line");
  });

  it("merges channel text when words are missing", () => {
    const norm = normalizeXaiSttResponse({
      channels: [{ text: "come in" }, { text: "for promo" }],
    });
    assert.equal(norm.text, "come in for promo");
  });
});