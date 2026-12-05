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
});