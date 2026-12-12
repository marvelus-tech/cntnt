import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseEditRecipe } from "../src/schema.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = [
  "soshl-house.json",
  "karen-style.json",
  "typewriter-warm.json",
  "bottom-caption.json",
] as const;

describe("golden EditRecipe fixtures", () => {
  for (const name of fixtures) {
    it(`parses and snapshot-stable fields for ${name}`, () => {
      const raw = JSON.parse(
        readFileSync(join(root, "fixtures", name), "utf8"),
      ) as unknown;
      const recipe = parseEditRecipe(raw);
      assert.equal(recipe.exportPreset, "instagram_reel_1080x1920");
      assert.equal(recipe.width, 1080);
      assert.equal(recipe.height, 1920);
      assert.ok(recipe.textLayers.length >= 1);
      const snapshot = JSON.stringify({
        id: recipe.id,
        schemaVersion: recipe.schemaVersion,
        layerIds: recipe.textLayers.map((l) => l.composition),
        durationSec: recipe.durationSec,
      });
      assert.match(snapshot, /"schemaVersion":"1\.0\.0"/);
    });
  }
});