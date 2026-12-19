import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
  HouseAnalyzeBlockedError,
  assertRealTranscripts,
} from "../src/reel/analyzeBlocked.js";

describe("assertRealTranscripts", () => {
  it("throws when every take is stub", () => {
    assert.throws(
      () =>
        assertRealTranscripts([
          {
            takeId: "main",
            model: "xai-stub-fallback",
            language: "en",
            stub: true,
            words: [{ text: "brief", start: 0, end: 0.2 }],
          },
        ]),
      (e: unknown) =>
        e instanceof HouseAnalyzeBlockedError &&
        e.message === HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
    );
  });

  it("throws when words are empty", () => {
    assert.throws(
      () =>
        assertRealTranscripts([
          {
            takeId: "main",
            model: "xai-stt",
            language: "en",
            stub: false,
            words: [],
          },
        ]),
      HouseAnalyzeBlockedError,
    );
  });

  it("passes when at least one real transcript exists", () => {
    assert.doesNotThrow(() =>
      assertRealTranscripts([
        {
          takeId: "main",
          model: "xai-stt",
          language: "en",
          stub: false,
          words: [{ text: "hello", start: 0, end: 0.3 }],
        },
      ]),
    );
  });
});