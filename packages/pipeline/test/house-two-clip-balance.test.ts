import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { phraseOutputSpans, type PhraseEdl } from "@cntnt/edit-recipe";
import { finalizeStoryboardShots } from "../src/reel/finalizeStoryboardShots.js";
import { buildOutputStoryboard } from "../src/reel/storyboardTimeline.js";

const twoClipProjectPhrases: PhraseEdl[] = [
  {
    id: "h1",
    src: "main",
    s: 0,
    e: 3.4,
    gapAfter: 0.12,
    text: "Opening hook one",
    kind: "hook",
    approved: true,
  },
  {
    id: "h2",
    src: "main",
    s: 3.52,
    e: 6.85,
    gapAfter: 0.1,
    text: "Opening hook two",
    kind: "hook",
    approved: true,
  },
  {
    id: "h3",
    src: "main",
    s: 6.95,
    e: 9.95,
    gapAfter: 0.18,
    text: "Opening hook three",
    kind: "hook",
    approved: true,
  },
  {
    id: "b1",
    src: "main",
    s: 10.13,
    e: 11.9,
    gapAfter: 0.05,
    text: "Body line before end card",
    kind: "line",
    approved: true,
  },
];

const clips = [
  {
    id: "C1",
    file: "broll/clip_1_C1.mov",
    kind: "broll" as const,
    mediaProbe: {
      path: "broll/clip_1_C1.mov",
      codec: "hevc",
      durationSec: 12.88,
      probeSource: "ffprobe" as const,
    },
  },
  {
    id: "C2",
    file: "broll/clip_2_C2.mov",
    kind: "broll" as const,
    mediaProbe: {
      path: "broll/clip_2_C2.mov",
      codec: "hevc",
      durationSec: 7.95,
      probeSource: "ffprobe" as const,
    },
  },
];

function clipScreenTime(
  shots: Array<{ clip?: string; t0: number; t1: number; type: string }>,
  clipId: string,
  contentEnd: number,
): number {
  return shots
    .filter((s) => s.clip === clipId && s.type !== "card")
    .reduce((sum, s) => sum + Math.min(s.t1, contentEnd) - s.t0, 0);
}

describe("two-clip house storyboard balance", () => {
  it("caps hook visual so a long hook phrase block does not monopolize clip 1", () => {
    const built = buildOutputStoryboard(twoClipProjectPhrases, clips, []);
    const hookShot = built.shots.find((s) => s.type === "hook");
    assert.ok(hookShot);
    assert.ok(hookShot!.t1 <= 5.05);
    assert.ok(hookShot!.t1 < 6);
  });

  it("gives both clips visible time and covers to end card", () => {
    const built = buildOutputStoryboard(twoClipProjectPhrases, clips, []);
    assert.ok(built.endCard);
    const spans = phraseOutputSpans(twoClipProjectPhrases);
    const last = twoClipProjectPhrases[twoClipProjectPhrases.length - 1]!;
    const outputEnd = spans[spans.length - 1]!.outEnd + last.gapAfter;

    const shots = finalizeStoryboardShots(
      built.shots,
      clips,
      outputEnd,
      built.endCard,
      clips[0],
    );
    const contentEnd = built.endCard!.start;

    assert.ok(clipScreenTime(shots, "C1", contentEnd) >= 3.0);
    assert.ok(clipScreenTime(shots, "C2", contentEnd) >= 3.0);

    const minShot = Math.min(
      ...shots
        .filter((s) => s.t0 < contentEnd - 0.02 && s.type !== "card")
        .map((s) => Math.min(s.t1, contentEnd) - s.t0),
    );
    assert.ok(minShot >= 1.0 - 0.05);

    let cursor = 0;
    for (const shot of shots.filter((s) => s.t0 < contentEnd - 0.02)) {
      const t0 = shot.t0;
      const t1 = Math.min(shot.t1, contentEnd);
      assert.ok(t0 <= cursor + 0.06, `gap before shot at ${t0}, cursor ${cursor}`);
      cursor = Math.max(cursor, t1);
    }
    assert.ok(cursor >= contentEnd - 0.08);
  });
});