import {
  STYLE_PACK_META,
  type EditRecipe,
  type StylePackId,
} from "@cntnt/edit-recipe";
import { describe, expect, it } from "vitest";
import { shouldShowLookSpecimenOverlay } from "./StudioReelPreview";

const minimalRecipe = { id: "fixture" } as EditRecipe;

describe("shouldShowLookSpecimenOverlay", () => {
  it("hides specimen when a preview video is playing (timed captions in Remotion)", () => {
    expect(
      shouldShowLookSpecimenOverlay(minimalRecipe, false, "blob:preview"),
    ).toBe(false);
  });

  it("shows specimen only for look-only frames before preview footage exists", () => {
    expect(shouldShowLookSpecimenOverlay(minimalRecipe, false, null)).toBe(
      true,
    );
    expect(shouldShowLookSpecimenOverlay(minimalRecipe, false, undefined)).toBe(
      true,
    );
  });

  it("hides specimen while the aurora prepare overlay is visible", () => {
    expect(
      shouldShowLookSpecimenOverlay(minimalRecipe, true, null),
    ).toBe(false);
  });

  it("keeps specimen off export preview for every style pack", () => {
    for (const id of Object.keys(STYLE_PACK_META) as StylePackId[]) {
      const pack = STYLE_PACK_META[id];
      expect(pack.specimen.length).toBeGreaterThan(0);
      expect(
        shouldShowLookSpecimenOverlay(minimalRecipe, false, "https://clip.mp4"),
      ).toBe(false);
    }
  });
});