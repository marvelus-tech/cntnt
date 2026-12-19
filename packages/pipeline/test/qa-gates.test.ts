import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateCaptionGate,
  evaluateFrameSanityGate,
  evaluateLoudnessGate,
  evaluateVideoSpecGate,
  mergeRenderIntoManifest,
  runPostExportQa,
} from "../src/qa/index.js";

describe("QA gates", () => {
  it("accepts reference-shaped ffprobe", () => {
    const probe = {
      streams: [
        {
          codec_type: "video",
          codec_name: "h264",
          profile: "High",
          width: 1080,
          height: 1920,
          pix_fmt: "yuv420p",
          r_frame_rate: "30/1",
        },
        {
          codec_type: "audio",
          codec_name: "aac",
          sample_rate: "48000",
          channels: 2,
        },
      ],
    };
    const r = evaluateVideoSpecGate(probe);
    assert.equal(r.pass, true);
  });

  it("rejects solid-slate frame variance", () => {
    const flat = new Uint8Array(1080 * 1920 * 3);
    flat.fill(26);
    const r = evaluateFrameSanityGate(
      flat.reduce((v, b) => v + (b - 26) ** 2, 0) / flat.length,
    );
    assert.equal(r.pass, false);
  });

  it("accepts test pattern variance", () => {
    const rgb = new Uint8Array(300);
    for (let i = 0; i < rgb.length; i++) rgb[i] = (i * 17) % 256;
    const mean = rgb.reduce((a, b) => a + b, 0) / rgb.length;
    const variance =
      rgb.reduce((a, b) => a + (b - mean) ** 2, 0) / rgb.length;
    assert.equal(evaluateFrameSanityGate(variance).pass, true);
  });

  it("checks master loudness window", () => {
    assert.equal(
      evaluateLoudnessGate({
        integratedLufs: -14.1,
        truePeakDbtp: -1.2,
      }).pass,
      true,
    );
    assert.equal(
      evaluateLoudnessGate({
        integratedLufs: -10,
        truePeakDbtp: 0,
      }).pass,
      false,
    );
  });

  it("rejects vocabularyHint-only captions", () => {
    const hint = "come in for our promo today";
    const r = evaluateCaptionGate({
      captions: [
        {
          phraseId: "p1",
          start: 0,
          end: 1,
          lines: [
            [
              { text: "come", kind: "sans" },
              { text: "in", kind: "sans" },
              { text: "for", kind: "sans" },
              { text: "our", kind: "punch" },
              { text: "promo", kind: "punch" },
            ],
          ],
        },
      ],
      wordsByTake: {},
      vocabularyHint: hint,
      phraseTexts: ["come in for our promo"],
    });
    assert.equal(r.pass, false);
    assert.ok(r.failures.some((f) => f.includes("vocabularyHint")));
  });

  it("merges render QA into manifest", () => {
    const merged = mergeRenderIntoManifest(
      {
        schemaVersion: "1.0.0",
        sttModel: "xai",
        qaGates: { pass: true, failures: [] },
      },
      {
        renderStatus: "succeeded",
        exportQa: { pass: true, failures: [] },
      },
    );
    assert.equal(merged.renderStatus, "succeeded");
    assert.equal(merged.qaGates?.pass, true);
  });

  it("runPostExportQa aggregates checks", () => {
    const qa = runPostExportQa({
      ffprobe: {
        streams: [
          {
            codec_type: "video",
            codec_name: "h264",
            profile: "High",
            width: 1080,
            height: 1920,
            pix_fmt: "yuv420p",
            r_frame_rate: "30/1",
          },
          {
            codec_type: "audio",
            codec_name: "aac",
            sample_rate: "48000",
          },
        ],
      },
      frameVariance: 120,
    });
    assert.equal(qa.pass, true);
  });
});