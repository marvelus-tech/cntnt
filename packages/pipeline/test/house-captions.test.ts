import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseHouseReelProject } from "@cntnt/edit-recipe";
import {
  buildCaptionPlan,
  refineEndCard,
} from "../src/reel/buildCaptionPlan.js";
import { buildOutputStoryboard } from "../src/reel/storyboardTimeline.js";

const __dir = dirname(fileURLToPath(import.meta.url));
const golden = parseHouseReelProject(
  JSON.parse(
    readFileSync(
      join(__dir, "../../edit-recipe/fixtures/house-reel-golden.json"),
      "utf8",
    ),
  ),
);

describe("house caption plan (phase 11)", () => {
  it("builds per-phrase kinetic tokens on the output clock", () => {
    const storyboard = buildOutputStoryboard(
      golden.phrases,
      golden.sources.clips,
      golden.sources.stills,
    );
    const wordsByTake: Record<
      string,
      Array<{ text: string; start: number; end: number }>
    > = {
      main: [
        { text: "AI", start: 1.82, end: 2.05 },
        { text: "isn't", start: 2.06, end: 2.2 },
        { text: "gonna", start: 2.21, end: 2.35 },
        { text: "take", start: 2.36, end: 2.48 },
        { text: "your", start: 2.49, end: 2.58 },
        { text: "job.", start: 2.59, end: 2.72 },
        { text: "Someone", start: 2.95, end: 3.2 },
        { text: "with", start: 3.21, end: 3.35 },
        { text: "AI", start: 3.36, end: 3.55 },
        { text: "will.", start: 3.56, end: 3.95 },
      ],
      outro: [
        { text: "Follow", start: 1.8, end: 2.2 },
        { text: "for", start: 2.21, end: 2.35 },
        { text: "more.", start: 2.36, end: 2.8 },
      ],
    };

    const captions = buildCaptionPlan({
      phrases: golden.phrases,
      shots: storyboard.shots,
      wordsByTake,
    });

    assert.equal(captions.length, golden.phrases.length);
    const hook = captions[0]!;
    assert.ok(hook.y != null && hook.y >= 330);
    assert.equal(hook.lines[0]![0]!.at, -0.3);
    assert.ok(hook.lines.flat().some((t) => t.kind === "accent"));

    const punch = hook.lines.flat().find((t) => t.kind === "accent");
    assert.ok(punch);
    assert.equal(punch!.color, "accent");
    assert.ok((punch!.size ?? 0) >= 200);
  });

  it("refines end card hold from timeline tail", () => {
    const end = refineEndCard(golden.phrases, golden.endCard);
    assert.ok(end);
    assert.ok(end!.hold >= 0.5 && end!.hold <= 2.5);
    assert.ok(end!.start >= 0);
  });
});