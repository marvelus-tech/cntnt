import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  mediaRenderInputHash,
  sourceClipFingerprint,
  exportDurationSeconds,
} from "./marginMediaRender.js";

const baseRecipe = {
  schemaVersion: "1.0.0",
  exportPreset: "instagram_reel_1080x1920",
  durationSec: 20,
  width: 1080,
  height: 1920,
  textLayers: [
    {
      id: "h1",
      zIndex: 1,
      startSec: 0,
      endSec: 2,
      behindSubject: false,
      composition: "HookTypography",
      props: { text: "Hi" },
    },
  ],
  audio: { preset: "soshl_house_voice_v2" },
  houseSourceUrls: { "voice/main": "https://a.blob/v.webm" },
} satisfies EditRecipe;

describe("marginMediaRender fingerprints", () => {
  it("source fingerprint changes when clip URLs change", () => {
    const a = sourceClipFingerprint(baseRecipe);
    const b = sourceClipFingerprint({
      ...baseRecipe,
      houseSourceUrls: { "voice/main": "https://a.blob/other.webm" },
    });
    assert.notEqual(a, b);
  });

  it("input hash is stable for identical recipe", () => {
    const one = mediaRenderInputHash(baseRecipe);
    const two = mediaRenderInputHash({ ...baseRecipe });
    assert.equal(one, two);
  });

  it("free watermark duration cap uses recipe duration", () => {
    assert.equal(exportDurationSeconds({ ...baseRecipe, durationSec: 28 }), 28);
  });
});