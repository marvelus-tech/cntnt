import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PhraseEdl } from "@cntnt/edit-recipe";
import {
  mainVoiceProbeDurationSec,
  resolveHouseRecipeDurationSec,
} from "../src/reel/houseExportDuration.js";
import { mergeHouseProjectIntoRecipe } from "../src/reel/mergeHouseRecipe.js";
import { parseEditRecipe, parseHouseReelProject } from "@cntnt/edit-recipe";

const samplePhrases: PhraseEdl[] = [
  {
    id: "p1",
    src: "main",
    s: 0,
    e: 3,
    gapAfter: 0.2,
    text: "hook line",
    kind: "hook",
    approved: true,
  },
  {
    id: "p2",
    src: "main",
    s: 3.2,
    e: 6.1,
    gapAfter: 0.15,
    text: "body",
    kind: "line",
    approved: true,
  },
];

describe("house export duration", () => {
  it("does not keep a stale longer recipe.durationSec after house merge", () => {
    const houseProject = parseHouseReelProject({
      schemaVersion: "1.0.0",
      brand: {
        name: "R33L",
        handle: "@r33l",
        textColor: "#EFEAD8",
        accent: "#C8F55A",
        ink: "#10110E",
      },
      sources: {
        voice: [{ id: "main", file: "voice/main.mp3" }],
        clips: [],
        stills: [],
      },
      phrases: samplePhrases,
      shots: [],
      captions: [],
      cutListApproved: false,
    });
    const base = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "stale",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 13,
      width: 1080,
      height: 1920,
      textLayers: [
        {
          id: "x",
          composition: "HouseKineticCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 4,
          behindSubject: false,
          props: {
            words: [{ text: "hi", kind: "sans" }],
            color: "#EFEAD8",
            accentColor: "#C8F55A",
            baseFontSize: 80,
            appearSec: 0.2,
          },
        },
      ],
      audio: { preset: "soshl_house_voice_v2" },
    });
    const merged = mergeHouseProjectIntoRecipe(base, houseProject);
    assert.ok(merged.durationSec < 10);
    assert.equal(
      merged.durationSec,
      resolveHouseRecipeDurationSec(samplePhrases),
    );
  });

  it("floors duration toward probed voice length when phrases end early", () => {
    const resolved = resolveHouseRecipeDurationSec(samplePhrases, 12.1);
    assert.ok(resolved >= 12);
  });

  it("reads main voice probe duration", () => {
    const house = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "house_voice_probe",
      styleFlavor: "soshl-house-default",
      brand: {
        name: "R",
        handle: "@r",
        textColor: "#fff",
        accent: "#0f0",
        ink: "#000",
        fontMain: "Inter",
        fontContrast: "Serif",
      },
      sources: {
        voice: [
          {
            id: "main",
            file: "voice/v.mp3",
            mediaProbe: {
              durationSec: 12.05,
              codec: "mp3",
              width: 0,
              height: 0,
            },
          },
        ],
        clips: [],
        stills: [],
      },
      phrases: samplePhrases,
      shots: [],
      captions: [],
      cutListApproved: false,
    });
    assert.equal(mainVoiceProbeDurationSec(house), 12.05);
  });
});