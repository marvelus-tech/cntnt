import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeEnergyRegions } from "../src/reel/energyRegions.js";
import {
  buildPhrasesFromEnergyTranscript,
  cleanTranscriptWords,
  gapAfterBetween,
} from "../src/reel/phrasesFromTranscript.js";
import type { TranscribeWord } from "../src/reel/transcribe.js";

const sr = 48_000;

function toneBurst(startSec: number, endSec: number, amp = 0.25): Float32Array {
  const len = Math.ceil(endSec * sr);
  const samples = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    if (t >= startSec && t < endSec) {
      samples[i] = amp * Math.sin(2 * Math.PI * 220 * t);
    }
  }
  return samples;
}

describe("house cut EDL (phase 9)", () => {
  it("keeps hmm and drops um fillers", () => {
    const words: TranscribeWord[] = [
      { text: "um", start: 0.1, end: 0.2 },
      { text: "hmm", start: 0.25, end: 0.5 },
      { text: "okay", start: 0.55, end: 0.9 },
    ];
    const { words: cleaned, droppedFillers } = cleanTranscriptWords(words);
    assert.equal(droppedFillers, 1);
    assert.equal(cleaned.length, 2);
    assert.equal(cleaned[0]!.text, "hmm");
  });

  it("uses energy region edges for phrase bounds", () => {
    const samples = toneBurst(0, 1.2);
    const regions = computeEnergyRegions(samples, sr, { thresholdDb: -40 });
    const words: TranscribeWord[] = [
      { text: "Hello", start: 0.3, end: 0.6 },
      { text: "world", start: 0.65, end: 0.95 },
    ];
    const phrases = buildPhrasesFromEnergyTranscript(words, regions, {
      takeId: "main",
      hookPhraseCount: 1,
    });
    assert.equal(phrases.length, 1);
    assert.ok(phrases[0]!.s <= regions[0]!.startSec + 0.1);
    assert.ok(phrases[0]!.e >= regions[0]!.endSec - 0.05);
    assert.match(phrases[0]!.cutHint ?? "", /Energy-primary/);
  });

  it("clamps pause gaps per vo_pipeline rules", () => {
    const g = gapAfterBetween(1.0, 2.0, "Done?");
    assert.ok(g.gap >= 0.26);
    assert.equal(g.clamped, true);
  });
});