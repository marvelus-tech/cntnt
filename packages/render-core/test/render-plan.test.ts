import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseEditRecipe } from "../../edit-recipe/src/schema.js";
import { buildRenderPlan } from "../src/renderPlan.js";

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../edit-recipe/fixtures",
);

describe("buildRenderPlan", () => {
  it("includes mask keyframe times for karen-style fixture", () => {
    const recipe = parseEditRecipe(
      JSON.parse(readFileSync(join(fixtures, "karen-style.json"), "utf8")),
    );
    const plan = buildRenderPlan("job_test", recipe);
    assert.equal(plan.durationInFrames, 240);
    assert.deepEqual(plan.maskKeyframeTimes, [0, 4, 8]);
    assert.match(plan.audioFilter, /loudnorm/);
  });

  it("includes section ranges for houseProject", () => {
    const base = parseEditRecipe(
      JSON.parse(readFileSync(join(fixtures, "soshl-house.json"), "utf8")),
    );
    const houseProject = JSON.parse(
      readFileSync(join(fixtures, "house-reel-golden.json"), "utf8"),
    );
    const recipe = { ...base, houseProject, renderPreset: "soshl-house" as const };
    const plan = buildRenderPlan("job_house_edl", recipe);
    assert.ok(plan.sectionRanges);
    assert.equal(plan.sectionRanges!.length, 3);
  });

  it("adds house grade filters for soshl-house preset", () => {
    const base = parseEditRecipe(
      JSON.parse(readFileSync(join(fixtures, "karen-style.json"), "utf8")),
    );
    const recipe = { ...base, renderPreset: "soshl-house" as const };
    const plan = buildRenderPlan("job_house", recipe);
    assert.equal(plan.renderPreset, "soshl-house");
    assert.match(plan.videoGradeFilter ?? "", /eq=contrast=1\.08/);
    assert.match(plan.hookGradeFilter ?? "", /eq=contrast/);
  });
});