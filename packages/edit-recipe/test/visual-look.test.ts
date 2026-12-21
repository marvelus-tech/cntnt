import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COLOR_GRADE_CSS,
  COLOR_GRADE_FFMPEG,
  DEFAULT_VISUAL_LOOK,
  lookAfterPackChange,
  mergeVisualLook,
  overridesFromVisual,
  parseEditRecipe,
  resolveVisualLook,
  serializeVisualLook,
} from "../src/index.js";

const base = {
  schemaVersion: "1.0.0",
  exportPreset: "instagram_reel_1080x1920",
  fps: 30,
  durationSec: 8,
  width: 1080,
  height: 1920,
  textLayers: [
    {
      id: "cap",
      composition: "BottomCaption",
      zIndex: 1,
      startSec: 0,
      endSec: 4,
      props: { text: "Line" },
    },
  ],
  audio: { preset: "reel_hook_v1" },
};

describe("visual look", () => {
  it("defaults when visual is omitted", () => {
    const recipe = parseEditRecipe(base);
    assert.equal(recipe.visual, undefined);
    assert.deepEqual(resolveVisualLook(recipe.visual), DEFAULT_VISUAL_LOOK);
    assert.deepEqual(resolveVisualLook(undefined), {
      stylePack: "bold_clean",
      colorGrade: "natural",
      accentColor: "lime",
    });
  });

  it("keeps omitted look fields off the parsed recipe", () => {
    const recipe = parseEditRecipe({
      ...base,
      visual: {
        preset: "soshl-house",
        grade: { contrast: 1.08, saturation: 1.1, gamma: 0.97 },
      },
    });
    assert.equal(recipe.visual?.stylePack, undefined);
    assert.equal(recipe.visual?.colorGrade, undefined);
    assert.equal(recipe.visual?.accentColor, undefined);
    assert.deepEqual(resolveVisualLook(recipe.visual), DEFAULT_VISUAL_LOOK);
    assert.deepEqual(overridesFromVisual(recipe.visual), {
      grade: false,
      accent: false,
    });
  });

  it("serializes the three look fields and round-trips them", () => {
    const look = {
      stylePack: "editorial" as const,
      colorGrade: "warm_film" as const,
      accentColor: "blush" as const,
    };
    assert.deepEqual(serializeVisualLook(look), look);
    const stored = mergeVisualLook(
      parseEditRecipe({
        ...base,
        visual: { preset: "soshl-house", grade: { contrast: 1.2, saturation: 1, gamma: 1 } },
      }),
      look,
    );
    assert.equal(stored.visual?.stylePack, "editorial");
    assert.equal(stored.visual?.colorGrade, "warm_film");
    assert.equal(stored.visual?.accentColor, "blush");
    assert.equal(stored.visual?.grade?.contrast, 1.2);
    const again = parseEditRecipe(stored);
    assert.deepEqual(resolveVisualLook(again.visual), look);
  });

  it("rejects an unknown pack and still accepts a recipe that omits it", () => {
    assert.throws(() =>
      parseEditRecipe({
        ...base,
        visual: { stylePack: "neon" },
      }),
    );
  });

  it("pack change fills recommended grade and accent unless overridden", () => {
    const start = DEFAULT_VISUAL_LOOK;
    const next = lookAfterPackChange(start, "tech", { grade: false, accent: false });
    assert.deepEqual(next, {
      stylePack: "tech",
      colorGrade: "moody_tungsten",
      accentColor: "amber",
    });
    const held = lookAfterPackChange(
      { stylePack: "bold_clean", colorGrade: "natural", accentColor: "ink" },
      "editorial",
      { grade: false, accent: true },
    );
    assert.equal(held.colorGrade, "warm_film");
    assert.equal(held.accentColor, "ink");
    assert.equal(
      overridesFromVisual({
        stylePack: "editorial",
        colorGrade: "natural",
        accentColor: "blush",
      }).grade,
      true,
    );
  });

  it("css and ffmpeg grade strings are the preview pair", () => {
    assert.equal(COLOR_GRADE_CSS.natural, "contrast(1.06) saturate(1.08)");
    assert.equal(
      COLOR_GRADE_CSS.warm_film,
      "contrast(1.04) saturate(0.95) sepia(0.08)",
    );
    assert.equal(
      COLOR_GRADE_CSS.moody_tungsten,
      "contrast(1.15) brightness(0.94) saturate(0.94) sepia(0.14)",
    );
    assert.match(COLOR_GRADE_FFMPEG.natural, /^eq=contrast=1\.08/);
    assert.match(COLOR_GRADE_FFMPEG.warm_film, /^curves=/);
    assert.match(COLOR_GRADE_FFMPEG.warm_film, /colorbalance=/);
    assert.match(COLOR_GRADE_FFMPEG.warm_film, /eq=/);
    assert.match(COLOR_GRADE_FFMPEG.moody_tungsten, /^eq=/);
    assert.match(COLOR_GRADE_FFMPEG.moody_tungsten, /colorbalance=/);
    assert.match(COLOR_GRADE_FFMPEG.moody_tungsten, /vignette=/);
  });
});
