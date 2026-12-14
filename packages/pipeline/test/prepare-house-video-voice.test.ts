import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import type { TranscribeProvider } from "../src/reel/transcribe.js";

const fixtureProvider: TranscribeProvider = async (req) => ({
  takeId: req.takeId,
  model: "test-fixture",
  language: "en",
  stub: false,
  words: [
    { text: "Hook", start: 0.2, end: 0.5 },
    { text: "line", start: 0.55, end: 0.9 },
  ],
});

describe("prepareHouseReel video-only uploads", () => {
  it("promotes the first video to voice when no audio file is present", async () => {
    const result = await prepareHouseReel(
      {
        assets: [
          { name: "main-take.mov", mime: "video/quicktime" },
          { name: "broll-sky.mov", mime: "video/quicktime" },
        ],
        brand: { name: "Acme", handle: "@acme" },
      },
      { transcribeProvider: fixtureProvider },
    );

    assert.equal(result.houseProject.sources.voice.length, 1);
    assert.match(result.houseProject.sources.voice[0]!.file, /main-take/);
    assert.equal(result.houseProject.sources.clips.length, 1);
    assert.ok(result.recipe.durationSec <= 60);
  });
});