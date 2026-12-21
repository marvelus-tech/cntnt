import {
  DEFAULT_VISUAL_LOOK,
  mergeVisualLook,
  parseEditRecipe,
  resolveVisualLook,
  serializeVisualLook,
  type EditRecipe,
} from "@cntnt/edit-recipe";
import { describe, expect, it } from "vitest";

const base = {
  schemaVersion: "1.0.0",
  exportPreset: "instagram_reel_1080x1920" as const,
  fps: 30,
  durationSec: 8,
  width: 1080 as const,
  height: 1920 as const,
  textLayers: [
    {
      id: "cap",
      composition: "BottomCaption" as const,
      zIndex: 1,
      startSec: 0,
      endSec: 4,
      props: { text: "Line" },
    },
  ],
  audio: { preset: "reel_hook_v1" as const },
};

describe("studio look persistence", () => {
  it("omitted visual resolves to bold clean, natural, lime", () => {
    const recipe = parseEditRecipe(base);
    expect(recipe.visual?.stylePack).toBeUndefined();
    expect(resolveVisualLook(recipe.visual)).toEqual(DEFAULT_VISUAL_LOOK);
  });

  it("serializes stylePack, colorGrade, and accentColor onto the recipe", () => {
    const look = serializeVisualLook({
      stylePack: "indie_film",
      colorGrade: "warm_film",
      accentColor: "butter",
    });
    const stored = mergeVisualLook(parseEditRecipe(base) as EditRecipe, look);
    expect(stored.visual).toMatchObject(look);
    const raw = JSON.parse(JSON.stringify(stored)) as { visual: typeof look };
    expect(raw.visual.stylePack).toBe("indie_film");
    expect(raw.visual.colorGrade).toBe("warm_film");
    expect(raw.visual.accentColor).toBe("butter");
  });

  it("a recipe that omits the new fields still parses", () => {
    const legacy = parseEditRecipe({
      ...base,
      visual: { preset: "legacy" },
    });
    expect(legacy.visual?.preset).toBe("legacy");
    expect(legacy.visual?.stylePack).toBeUndefined();
    expect(resolveVisualLook(legacy.visual).stylePack).toBe("bold_clean");
  });
});
