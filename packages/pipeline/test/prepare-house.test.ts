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
    { text: "AI", start: 0.2, end: 0.5 },
    { text: "isn't", start: 0.55, end: 0.9 },
    { text: "gonna", start: 0.95, end: 1.2 },
    { text: "take", start: 1.25, end: 1.5 },
    { text: "your", start: 1.55, end: 1.75 },
    { text: "job", start: 1.8, end: 2.1 },
  ],
});

describe("prepareHouseReel orchestration", () => {
  it("probes assets, transcribes, builds phrases, and merges recipe", async () => {
    const result = await prepareHouseReel(
      {
        assets: [
          { name: "main.m4a", mime: "audio/mp4" },
          { name: "sky-hook.mov", mime: "video/quicktime" },
        ],
        brand: { name: "Acme", handle: "@acme" },
        vocabularyHint: "founder reel",
      },
      { transcribeProvider: fixtureProvider },
    );

    assert.equal(result.houseProject.brand.name, "Acme");
    assert.equal(result.houseProject.sources.voice.length, 1);
    assert.equal(result.houseProject.sources.clips.length, 1);
    assert.ok(result.houseProject.phrases.length >= 1);
    assert.equal(result.cutList.length, result.houseProject.phrases.length);
    assert.equal(result.recipe.renderPreset, "soshl-house");
    assert.ok(result.recipe.houseProject);
    assert.equal(result.ingest.length, 2);
    assert.match(result.ingest[0]!.extractPlan?.extractCommand ?? "", /48000/);
    assert.equal(result.stubPipeline, false);
    assert.equal(result.recipe.audio.preset, "soshl_house_voice_v2");
    assert.ok(result.houseProject.captions.length >= 1);
    assert.ok(result.houseProject.endCard);
    assert.ok(result.houseProject.captions[0]!.lines[0]![0]);
  });

  it("honors SOSHL_HOUSE_AUDIO_PRESET=v1 rollback", async () => {
    const result = await prepareHouseReel(
      {
        assets: [{ name: "main.m4a", mime: "audio/mp4" }],
        brand: { name: "Acme", handle: "@acme" },
      },
      {
        transcribeProvider: fixtureProvider,
        env: { SOSHL_HOUSE_AUDIO_PRESET: "v1" },
      },
    );
    assert.equal(result.recipe.audio.preset, "soshl_house_voice_v1");
  });
});