import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseHouseReelProject } from "@cntnt/edit-recipe";
import {
  buildCutListFromPhrases,
  cutListReadyForAssembly,
} from "../src/reel/cutList.js";
import { computeEnergyRegions } from "../src/reel/energyRegions.js";
import { planAudioExtract, probeMediaMetadata } from "../src/reel/mediaIngest.js";
import { analyzeStyleFlavor } from "../src/reel/visionIngest.js";

const fixtureRoot = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../edit-recipe/fixtures",
);

describe("reel house pipeline stubs", () => {
  it("probes phone HEVC via ffprobe JSON (not filename guess)", () => {
    const probe = probeMediaMetadata("clips/HOOK_CLIP.mov", {
      format: { duration: "30.0" },
      streams: [
        {
          codec_type: "video",
          codec_name: "hevc",
          width: 1920,
          height: 1080,
          r_frame_rate: "30000/1001",
          side_data_list: [{ rotation: -90 }],
        },
        {
          codec_type: "audio",
          codec_name: "aac",
          sample_rate: "48000",
          channels: 1,
        },
      ],
    });
    assert.equal(probe.codec, "hevc");
    assert.equal(probe.rotation, -90);
    assert.equal(probe.probeSource, "ffprobe");
    assert.equal(probe.audioSampleRate, 48_000);
  });

  it("plans 48 kHz mono extract command", () => {
    const plan = planAudioExtract("voice/main.m4a", "/tmp/main_48k.wav");
    assert.match(plan.extractCommand, /-ar 48000/);
    assert.equal(plan.audioExtractTarget, "/tmp/main_48k.wav");
  });

  it("finds energy regions on synthetic tone burst", () => {
    const sr = 48_000;
    const samples = new Float32Array(sr * 2);
    for (let i = 0; i < samples.length; i++) {
      const t = i / sr;
      samples[i] = t > 0.5 && t < 1.0 ? 0.3 : 0.0001;
    }
    const regions = computeEnergyRegions(samples, sr, { thresholdDb: -40 });
    assert.ok(regions.length >= 1);
    assert.ok(regions[0]!.startSec < 0.6);
  });

  it("builds cut list and respects manual approve", () => {
    const project = parseHouseReelProject(
      JSON.parse(readFileSync(join(fixtureRoot, "house-reel-golden.json"), "utf8")),
    );
    const rows = buildCutListFromPhrases(project.phrases);
    assert.equal(rows.length, 3);
    assert.equal(cutListReadyForAssembly(rows), false);
    assert.equal(
      cutListReadyForAssembly(
        rows.map((r) => ({ ...r, approved: true })),
      ),
      true,
    );
  });

  it("vision ingest uses heuristic without API key", async () => {
    const r = await analyzeStyleFlavor({
      fileName: "template-dark-hook.png",
      mime: "image/png",
    });
    assert.equal(r.source, "heuristic-placeholder");
    assert.equal(r.styleFlavor, "house-ink-heavy");
  });
});