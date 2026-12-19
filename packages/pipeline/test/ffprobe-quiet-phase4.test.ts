import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseFfprobeJson,
  rotationDegreesFromStream,
} from "../src/reel/ffprobeParse.js";
import { inferProbeFromPath } from "../src/reel/mediaIngest.js";
import {
  detectQuietStretches,
  pickStage1NoiseProfileWindow,
} from "../src/reel/quietStretches.js";
import { houseFfmpegRotationFilter } from "@cntnt/edit-recipe";

describe("phase 4 ffprobe + quiet stretches", () => {
  it("parses HEVC rotation -90 from side_data", () => {
    const probe = parseFfprobeJson("broll/hook.mov", {
      format: { duration: "12.5" },
      streams: [
        {
          codec_type: "video",
          codec_name: "hevc",
          width: 1920,
          height: 1080,
          r_frame_rate: "30/1",
          side_data_list: [{ rotation: -90 }],
        },
        {
          codec_type: "audio",
          codec_name: "aac",
          sample_rate: "48000",
          channels: 2,
        },
      ],
    });
    assert.equal(probe.codec, "hevc");
    assert.equal(probe.rotation, -90);
    assert.equal(probe.audioStreamCount, 1);
    assert.equal(probe.probeSource, "ffprobe");
    assert.equal(rotationDegreesFromStream({ tags: { rotate: "90" } }), 90);
  });

  it("maps -90 rotation to ffmpeg transpose=2", () => {
    assert.equal(houseFfmpegRotationFilter(-90), "transpose=2");
    assert.equal(houseFfmpegRotationFilter(0), undefined);
  });

  it("detects quiet stretch in synthetic gap", () => {
    const sr = 48_000;
    const samples = new Float32Array(sr * 3);
    for (let i = 0; i < samples.length; i++) {
      const t = i / sr;
      samples[i] = t > 0.4 && t < 1.2 ? 0.35 : 0.0002;
    }
    const stretches = detectQuietStretches(samples, sr, { minDurationSec: 0.2 });
    assert.ok(stretches.length >= 1);
    const window = pickStage1NoiseProfileWindow(stretches, "main");
    assert.ok(window);
    assert.ok(window[1] - window[0] >= 0.2);
  });

  it("infers path fallback is marked infer source", () => {
    const probe = inferProbeFromPath("clip/unknown.bin");
    assert.equal(probe.probeSource, "infer");
    assert.equal(probe.codec, "unknown");
  });
});