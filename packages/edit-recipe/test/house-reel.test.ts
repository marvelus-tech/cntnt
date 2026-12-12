import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  houseFfmpegEqFilter,
  parseHouseReelProject,
  phraseOutputSpans,
  SOSHL_HOUSE_BROLL_GRADE,
} from "../src/houseReel.js";
import { parseEditRecipe } from "../src/schema.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("HouseReelProject golden fixture", () => {
  it("parses house-reel-golden.json and computes output spans", () => {
    const raw = JSON.parse(
      readFileSync(join(root, "fixtures", "house-reel-golden.json"), "utf8"),
    ) as unknown;
    const project = parseHouseReelProject(raw);
    assert.equal(project.schemaVersion, "1.0.0");
    assert.equal(project.phrases.length, 3);
    const spans = phraseOutputSpans(project.phrases);
    assert.equal(spans[0]!.id, "p01");
    assert.equal(spans[0]!.outStart, 0);
    assert.ok(spans[1]!.outStart > spans[0]!.outEnd);
    assert.equal(project.phrases.find((p) => p.id === "p22")!.approved, false);
  });

  it("embeds houseProject on EditRecipe when soshl-house preset", () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      exportPreset: "instagram_reel_1080x1920",
      durationSec: 12,
      width: 1080,
      height: 1920,
      renderPreset: "soshl-house",
      houseProject: JSON.parse(
        readFileSync(join(root, "fixtures", "house-reel-golden.json"), "utf8"),
      ),
      textLayers: [
        {
          id: "t1",
          zIndex: 1,
          startSec: 0,
          endSec: 4,
          composition: "HookTypography",
          props: { text: "HOUSE" },
        },
      ],
      audio: { preset: "reel_hook_v1" },
    });
    assert.equal(recipe.renderPreset, "soshl-house");
    assert.equal(recipe.houseProject?.brand.name, "Soshl");
  });

  it("builds default B-roll ffmpeg grade filter", () => {
    const f = houseFfmpegEqFilter(SOSHL_HOUSE_BROLL_GRADE);
    assert.match(f, /eq=contrast=1\.08/);
    assert.match(f, /saturation=1\.1/);
    assert.match(f, /gamma=0\.97/);
  });
});