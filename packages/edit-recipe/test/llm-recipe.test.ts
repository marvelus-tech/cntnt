import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseEditRecipeFromLlm,
  unwrapLlmRecipePayload,
} from "../src/llmRecipe.js";

describe("unwrapLlmRecipePayload", () => {
  it("unwraps nested recipe object", () => {
    const inner = { schemaVersion: "1.0.0", durationSec: 8 };
    assert.deepEqual(
      unwrapLlmRecipePayload({ editRecipe: inner }),
      inner,
    );
  });
});

describe("parseEditRecipeFromLlm", () => {
  it("coerces short hex colors and fixes layer timing", () => {
    const recipe = parseEditRecipeFromLlm(
      {
        schemaVersion: "1.0.0",
        exportPreset: "instagram_reel_1080x1920",
        fps: 30,
        durationSec: 10,
        width: 1080,
        height: 1920,
        visual: { preset: "soshl-house" },
        textLayers: [
          {
            id: "hook",
            composition: "HouseKinetic",
            zIndex: 10,
            startSec: 0,
            endSec: 15,
            props: {
              words: [{ text: "Go", kind: "punch" }],
              color: "#fff",
              accentColor: "lime",
              baseFontSize: 120,
              appearSec: 0.16,
            },
          },
          {
            id: "cap",
            composition: "BottomCaption",
            zIndex: 12,
            startSec: 8,
            endSec: 9,
            props: {
              text: "Caption line for the reel",
              color: "#EFEAD8",
              highlightColor: "#C8F55A",
            },
          },
        ],
        audio: { preset: "soshl_house_voice" },
      },
      { stylePackId: "soshl-house-default", durationSec: 10 },
    );

    assert.equal(recipe.durationSec, 10);
    assert.equal(recipe.textLayers[0]?.composition, "HouseKineticCaption");
    assert.equal(recipe.textLayers[0]?.endSec, 10);
    assert.equal(
      (recipe.textLayers[0] as { props: { color: string } }).props.color.toLowerCase(),
      "#ffffff",
    );
    assert.equal(recipe.audio.preset, "soshl_house_voice_v2");
  });
});