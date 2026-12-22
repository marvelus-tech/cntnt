import {
  STYLE_PACK_META,
  type VisualLook,
} from "@cntnt/edit-recipe";
import { describe, expect, it } from "vitest";
import {
  LOOK_STYLE_PACK_HERO_SRC,
  previewTokensForPack,
} from "./StylePackStripCaption";

describe("style pack strip preview", () => {
  it("uses pack defaults on unselected cards", () => {
    const pack = STYLE_PACK_META.editorial;
    const live: VisualLook = {
      stylePack: "bold_clean",
      colorGrade: "moody_tungsten",
      accentColor: "ink",
    };
    expect(previewTokensForPack(pack, false, live.colorGrade, live.accentColor)).toEqual({
      grade: "warm_film",
      accent: "blush",
    });
  });

  it("mirrors live grade and accent on the selected card", () => {
    const pack = STYLE_PACK_META.bold_clean;
    const live: VisualLook = {
      stylePack: "bold_clean",
      colorGrade: "moody_tungsten",
      accentColor: "white",
    };
    expect(previewTokensForPack(pack, true, live.colorGrade, live.accentColor)).toEqual({
      grade: "moody_tungsten",
      accent: "white",
    });
  });

  it("points at an existing soshl hero asset", () => {
    expect(LOOK_STYLE_PACK_HERO_SRC).toMatch(/^\/hero\/soshl-hero-(coral|b|emerald)\.webp$/);
  });
});