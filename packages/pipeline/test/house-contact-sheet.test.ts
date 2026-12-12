import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  CONTACT_SHEET_COLUMNS_PER_ROW,
  CONTACT_SHEET_TILE_HEIGHT,
  CONTACT_SHEET_TILE_WIDTH,
  parseHouseReelProject,
} from "@cntnt/edit-recipe";
import { buildContactSheet } from "../src/reel/buildContactSheet.js";
import { attachHouseReviewArtifacts } from "../src/reel/houseReviewArtifacts.js";
import { outputTimelineDurationSec } from "../src/reel/buildCaptionPlan.js";

const __dir = dirname(fileURLToPath(import.meta.url));
const golden = parseHouseReelProject(
  JSON.parse(
    readFileSync(
      join(__dir, "../../edit-recipe/fixtures/house-reel-golden.json"),
      "utf8",
    ),
  ),
);

describe("house contact sheet (phase 12)", () => {
  it("samples hook, shots, captions, and end card on output time", () => {
    const durationSec = outputTimelineDurationSec(golden.phrases);
    const sheet = buildContactSheet({
      project: golden,
      durationSec,
    });
    assert.equal(sheet.tileWidth, CONTACT_SHEET_TILE_WIDTH);
    assert.equal(sheet.tileHeight, CONTACT_SHEET_TILE_HEIGHT);
    assert.equal(sheet.columnsPerRow, CONTACT_SHEET_COLUMNS_PER_ROW);
    assert.ok(sheet.tiles.length >= 4);
    assert.ok(sheet.tiles.some((t) => t.kind === "hook" && t.timeSec === 0));
    assert.ok(sheet.tiles.some((t) => t.kind === "end"));
    const times = sheet.tiles.map((t) => t.timeSec);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
  });

  it("attachHouseReviewArtifacts adds draft preview without fake MP4", () => {
    const enriched = attachHouseReviewArtifacts(golden, {
      width: 1080,
      height: 1920,
      fps: 30,
      durationSec: 72,
    });
    assert.ok(enriched.contactSheet?.tiles.length);
    assert.equal(enriched.draftPreview?.engine, "remotion");
    assert.equal(enriched.draftPreview?.status, "ready");
    assert.equal(enriched.draftPreview?.previewMp4Url, undefined);
    assert.ok(enriched.draftPreview?.modalJob?.sampleTimesSec.length);
  });
});