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

describe("house export render plan (phase 13)", () => {
  it("includes export encode and worker section keys", () => {
    const base = parseEditRecipe(
      JSON.parse(readFileSync(join(fixtures, "soshl-house.json"), "utf8")),
    );
    const houseProject = JSON.parse(
      readFileSync(join(fixtures, "house-reel-golden.json"), "utf8"),
    );
    const recipe = {
      ...base,
      houseProject: { ...houseProject, exportProfile: { tier: "chat" as const } },
      houseExportTier: "chat" as const,
      renderPreset: "soshl-house" as const,
    };
    const plan = buildRenderPlan("job_export", recipe);
    assert.equal(plan.houseExportTier, "chat");
    assert.equal(plan.houseExportEncode?.video.crf, 23);
    assert.deepEqual(plan.workerSectionKeys, ["hook", "rest", "end"]);
    assert.equal(plan.output.crf, 23);
  });
});