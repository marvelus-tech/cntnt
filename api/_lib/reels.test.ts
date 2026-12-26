import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  EXPORT_MAX_SECONDS,
  FREE_WATERMARK_MAX_SECONDS,
  creditsForReels,
  exportDurationSeconds,
  freeWatermarkedTrialEligible,
  mediaRenderInputHash,
  reelsRequiredForDuration,
  walletReelsFromCredits,
} from "./reels.js";

const baseRecipe = {
  schemaVersion: "1.0.0",
  exportPreset: "instagram_reel_1080x1920",
  fps: 30,
  durationSec: 28,
  width: 1080,
  height: 1920,
} as EditRecipe;

describe("reelsRequiredForDuration", () => {
  it("charges 1 reel up to 30s and 2 reels through 60s", () => {
    assert.equal(reelsRequiredForDuration(12), 1);
    assert.equal(reelsRequiredForDuration(30), 1);
    assert.equal(reelsRequiredForDuration(30.5), 2);
    assert.equal(reelsRequiredForDuration(60), 2);
  });

  it("rejects above export cap", () => {
    assert.throws(
      () => reelsRequiredForDuration(EXPORT_MAX_SECONDS + 1),
      RangeError,
    );
  });
});

describe("wallet and credits mapping", () => {
  it("maps legacy credits to whole reels", () => {
    assert.equal(walletReelsFromCredits(0), 0);
    assert.equal(walletReelsFromCredits(34), 0);
    assert.equal(walletReelsFromCredits(35), 1);
    assert.equal(walletReelsFromCredits(70), 2);
    assert.equal(creditsForReels(2), 70);
  });
});

describe("exportDurationSeconds", () => {
  it("uses house phrase clock over stale recipe.durationSec cap", () => {
    const recipe = {
      ...baseRecipe,
      durationSec: 60,
      houseProject: {
        schemaVersion: "1.0.0",
        brand: {
          name: "R",
          handle: "@r",
          textColor: "#fff",
          accent: "#0f0",
          ink: "#000",
        },
        sources: { voice: [], clips: [], stills: [] },
        phrases: [
          {
            id: "p1",
            src: "main",
            s: 0,
            e: 3,
            gapAfter: 0.1,
            text: "a",
            kind: "hook",
            approved: true,
          },
          {
            id: "p2",
            src: "main",
            s: 3.1,
            e: 6,
            gapAfter: 0.1,
            text: "b",
            kind: "line",
            approved: true,
          },
        ],
        shots: [],
        captions: [],
        cutListApproved: false,
      },
    } as EditRecipe;
    const d = exportDurationSeconds(recipe);
    assert.ok(d < 20);
    assert.equal(reelsRequiredForDuration(d), 1);
  });
});

describe("freeWatermarkedTrialEligible", () => {
  it("allows only full exports up to 30s", () => {
    assert.equal(freeWatermarkedTrialEligible(baseRecipe), true);
    assert.equal(
      freeWatermarkedTrialEligible({ ...baseRecipe, durationSec: 31 }),
      false,
    );
    assert.equal(
      freeWatermarkedTrialEligible(baseRecipe, ["hook"]),
      false,
    );
    assert.equal(exportDurationSeconds(baseRecipe), 28);
    assert.equal(FREE_WATERMARK_MAX_SECONDS, 30);
  });
});

describe("mediaRenderInputHash", () => {
  it("is stable for identical recipes", () => {
    const a = mediaRenderInputHash(baseRecipe);
    const b = mediaRenderInputHash({ ...baseRecipe });
    assert.equal(a, b);
    const c = mediaRenderInputHash({ ...baseRecipe, durationSec: 40 });
    assert.notEqual(a, c);
  });
});