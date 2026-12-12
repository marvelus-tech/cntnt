import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseEditRecipe } from "../../edit-recipe/src/schema.js";
import {
  buildConcatDemuxerLines,
  mergeSegmentFiles,
  sectionsRequested,
} from "../src/partialRender.js";
import { buildRenderPlan } from "../src/renderPlan.js";

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../edit-recipe/fixtures",
);

describe("partial render helpers", () => {
  it("requests only listed sections in timeline order", () => {
    assert.deepEqual(sectionsRequested(["end", "hook"]), ["hook", "end"]);
    assert.deepEqual(sectionsRequested(undefined), ["hook", "body", "end"]);
  });

  it("builds concat demuxer lines", () => {
    const text = buildConcatDemuxerLines([
      { section: "hook", path: "/tmp/seg_hook.mp4" },
      { section: "body", path: "/tmp/seg_body.mp4" },
    ]);
    assert.match(text, /seg_hook\.mp4/);
    assert.match(text, /file/);
  });

  it("merges fresh segments into existing map", () => {
    const merged = mergeSegmentFiles(
      { hook: "/old/hook.mp4", body: "/old/body.mp4", end: "/old/end.mp4" },
      [{ section: "hook", path: "/new/hook.mp4" }],
    );
    assert.equal(merged[0]!.path, "/new/hook.mp4");
    assert.equal(merged[1]!.section, "body");
  });

  it("adds sectionRanges and partial note when renderSections set", () => {
    const base = parseEditRecipe(
      JSON.parse(
        readFileSync(join(fixtures, "soshl-house.json"), "utf8"),
      ) as object,
    );
    const houseProject = JSON.parse(
      readFileSync(join(fixtures, "house-reel-golden.json"), "utf8"),
    );
    const recipe = {
      ...base,
      houseProject,
      renderPreset: "soshl-house" as const,
      renderSections: ["hook"] as const,
    };
    const plan = buildRenderPlan("job_partial", recipe);
    assert.ok(plan.sectionRanges?.length === 3);
    assert.ok(plan.partialRenderNote?.includes("concat"));
  });
});