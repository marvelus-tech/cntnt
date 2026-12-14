import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PhraseEdl } from "@cntnt/edit-recipe";
import { outputTimelineDurationSec } from "../src/reel/buildCaptionPlan.js";
import { MAX_EXPORT_SECONDS } from "../src/studioLimits.js";
import { trimPhrasesToTargetReelDuration } from "../src/reel/trimPhraseEdl.js";

function phrase(
  id: string,
  kind: PhraseEdl["kind"],
  durSec: number,
): PhraseEdl {
  return {
    id,
    src: "main",
    s: 0,
    e: durSec,
    gapAfter: 0.25,
    text: id,
    words: [0, 1],
    kind,
    approved: false,
  };
}

describe("trimPhrasesToTargetReelDuration", () => {
  it("keeps short reels unchanged", () => {
    const phrases = [
      phrase("h1", "hook", 3),
      phrase("b1", "line", 8),
      phrase("o1", "outro", 4),
    ];
    const result = trimPhrasesToTargetReelDuration(phrases);
    assert.equal(result.trimmed, false);
    assert.ok(result.outputDurationSec <= MAX_EXPORT_SECONDS);
  });

  it("drops trailing body phrases when output exceeds 60s", () => {
    const phrases: PhraseEdl[] = [
      phrase("h1", "hook", 4),
      phrase("h2", "hook", 4),
    ];
    for (let i = 0; i < 18; i++) {
      phrases.push(phrase(`b${i}`, "line", 4));
    }
    phrases.push(phrase("outro", "outro", 5));
    assert.ok(outputTimelineDurationSec(phrases) > MAX_EXPORT_SECONDS + 1);

    const result = trimPhrasesToTargetReelDuration(phrases);
    assert.equal(result.trimmed, true);
    assert.ok(result.outputDurationSec <= MAX_EXPORT_SECONDS + 0.05);
    assert.ok(result.phrases.some((p) => p.kind === "hook"));
  });
});