import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAudioFilterGraph } from "../src/audio.js";
import {
  HOUSE_VOICE_STAGE3_COMPRESSOR_FILTER,
  HOUSE_VOICE_V2_MASTER_FILTER,
  buildHouseVoiceMasterTwoPassFilter,
  buildHouseVoiceStage1Filter,
  houseAudioStages23Enabled,
  houseAudioStages45Enabled,
  houseAudioStages6Enabled,
  parseHouseVoiceAssemblyReport,
  parseHouseVoiceAudioReports,
  resolveHouseAudioPreset,
} from "../src/houseAudio.js";
import { parseEditRecipe } from "@cntnt/edit-recipe";

const filtersDir = join(dirname(fileURLToPath(import.meta.url)), "../filters");

describe("house audio v2 filters", () => {
  it("resolveHouseAudioPreset defaults to v2 and honors rollback env", () => {
    assert.equal(resolveHouseAudioPreset({}), "soshl_house_voice_v2");
    assert.equal(
      resolveHouseAudioPreset({ SOSHL_HOUSE_AUDIO_PRESET: "v1" }),
      "soshl_house_voice_v1",
    );
  });

  it("buildHouseVoiceStage1Filter matches reference main/outro chains", () => {
    const models = "/opt/cntnt/rnnoise-models";
    const main = buildHouseVoiceStage1Filter("main", models);
    assert.match(main, /volume=8dB/);
    assert.match(main, /arnndn=m=\/opt\/cntnt\/rnnoise-models\/bd\.rnnn:mix=0\.8/);
    assert.match(main, /0\.15 afftdn sn start;1\.30 afftdn sn stop/);
    assert.match(main, /afftdn=nr=6/);
    assert.doesNotMatch(main, /sh\.rnnn/);

    const outro = buildHouseVoiceStage1Filter("outro", models);
    assert.match(outro, /volume=10dB/);
    assert.match(outro, /bd\.rnnn:mix=1\.0/);
    assert.match(outro, /sh\.rnnn:mix=0\.5/);
    assert.match(outro, /afftdn=nr=8/);
  });

  it("soshl_house_voice_v2.ffgraph matches master helper", () => {
    const file = readFileSync(
      join(filtersDir, "soshl_house_voice_v2.ffgraph"),
      "utf8",
    ).trim();
    assert.equal(file.trim(), HOUSE_VOICE_V2_MASTER_FILTER);
  });

  it("stage3 compressor string matches reference §8.3", () => {
    assert.match(HOUSE_VOICE_STAGE3_COMPRESSOR_FILTER, /ratio=1\.8/);
    assert.match(HOUSE_VOICE_STAGE3_COMPRESSOR_FILTER, /threshold=0\.1/);
  });

  it("houseAudioStages23Enabled respects v1 rollback", () => {
    assert.equal(houseAudioStages23Enabled({}), true);
    assert.equal(
      houseAudioStages23Enabled({ SOSHL_HOUSE_AUDIO_PRESET: "v1" }),
      false,
    );
    assert.equal(
      houseAudioStages23Enabled({ HOUSE_AUDIO_STAGES_23: "0" }),
      false,
    );
  });

  it("buildHouseVoiceMasterTwoPassFilter includes measured keys", () => {
    const af = buildHouseVoiceMasterTwoPassFilter({
      measured_I: "-20",
      measured_TP: "-3",
      measured_LRA: "5",
      measured_thresh: "-30",
      offset: "0",
    });
    assert.match(af, /linear=true/);
    assert.match(af, /measured_I=-20/);
    assert.match(af, /alimiter=/);
  });

  it("houseAudioStages6Enabled respects v1 rollback", () => {
    assert.equal(houseAudioStages6Enabled({}), true);
    assert.equal(
      houseAudioStages6Enabled({ SOSHL_HOUSE_AUDIO_PRESET: "v1" }),
      false,
    );
    assert.equal(houseAudioStages6Enabled({ HOUSE_AUDIO_STAGES_6: "0" }), false);
  });

  it("houseAudioStages45Enabled respects v1 rollback", () => {
    assert.equal(houseAudioStages45Enabled({}), true);
    assert.equal(
      houseAudioStages45Enabled({ SOSHL_HOUSE_AUDIO_PRESET: "v1" }),
      false,
    );
    assert.equal(
      houseAudioStages45Enabled({ HOUSE_AUDIO_STAGES_45: "0" }),
      false,
    );
  });

  it("parseHouseVoiceAssemblyReport passthrough", () => {
    const report = parseHouseVoiceAssemblyReport({
      stage4: true,
      whooshCount: 3,
    });
    assert.equal(report?.stage4, true);
    assert.equal(report?.whooshCount, 3);
  });

  it("parseHouseVoiceAudioReports accepts array payload", () => {
    const rows = parseHouseVoiceAudioReports([
      { takeId: "main", stage2: true },
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.takeId, "main");
  });

  it("getAudioFilterGraph loads v2 mux preset", () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 10,
      width: 1080,
      height: 1920,
      textLayers: [
        {
          id: "cap",
          composition: "BottomCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "hi", color: "#ffffff" },
        },
      ],
      audio: { preset: "soshl_house_voice_v2" },
    });
    const graph = getAudioFilterGraph(recipe);
    assert.match(graph, /loudnorm=I=-14/);
    assert.match(graph, /alimiter=limit=0\.891/);
  });
});