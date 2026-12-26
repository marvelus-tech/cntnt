import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MediaProbeResult } from "../src/reel/mediaIngest.js";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import type { TranscribeProvider } from "../src/reel/transcribe.js";

const DUMMY_MEDIA_BYTES = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);

/** Realistic Modal `probe_media_web` shapes from production E2E (MP3 voice + MOV clips). */
const MODAL_VOICE_PROBE = {
  codec: "mp3",
  width: null,
  height: null,
  rotation: null,
  fps: null,
  durationSec: 13.42,
  audioSampleRate: 44100,
  audioChannels: 1,
  audioStreamCount: 1,
  probeSource: "ffprobe" as const,
};

const MODAL_CLIP_PROBE_A = {
  codec: "hevc",
  width: 1920,
  height: 1080,
  rotation: null,
  fps: 30,
  durationSec: 8,
  probeSource: "ffprobe" as const,
};

const MODAL_CLIP_PROBE_B = {
  codec: "hevc",
  width: 1080,
  height: 1920,
  rotation: null,
  fps: 30,
  durationSec: 7,
  probeSource: "ffprobe" as const,
};

const longFormTranscribe: TranscribeProvider = async (req) => ({
  takeId: req.takeId,
  model: "test-fixture",
  language: "en",
  stub: false,
  words: [
    { text: "Real", start: 0.1, end: 0.4 },
    { text: "founders", start: 0.45, end: 0.95 },
    { text: "ship", start: 1.0, end: 1.35 },
    { text: "fast", start: 1.4, end: 1.75 },
    { text: "with", start: 2.0, end: 2.2 },
    { text: "house", start: 2.25, end: 2.55 },
    { text: "cuts", start: 2.6, end: 2.95 },
    { text: "and", start: 3.2, end: 3.35 },
    { text: "tight", start: 3.4, end: 3.7 },
    { text: "pacing", start: 3.75, end: 4.2 },
    { text: "for", start: 4.5, end: 4.65 },
    { text: "one", start: 4.7, end: 4.9 },
    { text: "reel", start: 4.95, end: 5.3 },
    { text: "that", start: 5.6, end: 5.8 },
    { text: "lands", start: 5.85, end: 6.2 },
    { text: "the", start: 6.4, end: 6.55 },
    { text: "point", start: 6.6, end: 7.0 },
    { text: "before", start: 7.3, end: 7.65 },
    { text: "the", start: 7.7, end: 7.85 },
    { text: "outro", start: 7.9, end: 8.3 },
    { text: "hits", start: 8.5, end: 8.85 },
    { text: "home", start: 9.0, end: 9.4 },
    { text: "at", start: 9.7, end: 9.85 },
    { text: "thirteen", start: 9.9, end: 10.35 },
    { text: "seconds", start: 10.4, end: 10.95 },
    { text: "flat", start: 11.0, end: 11.4 },
    { text: "done", start: 12.6, end: 13.15 },
  ],
});

describe("prepareHouseReel Modal probe null fields", () => {
  it("plans one reel without Zod failure and ~12–14s duration", async () => {
    const result = await prepareHouseReel(
      {
        assets: [
          {
            name: "voiceover-spoken.mp3",
            mime: "audio/mpeg",
            rawBytes: DUMMY_MEDIA_BYTES,
          },
          {
            name: "clip1.mov",
            mime: "video/quicktime",
            rawBytes: DUMMY_MEDIA_BYTES,
          },
          {
            name: "clip2.mov",
            mime: "video/quicktime",
            rawBytes: DUMMY_MEDIA_BYTES,
          },
        ],
        brand: { name: "R33L", handle: "@r33l" },
      },
      {
        transcribeProvider: longFormTranscribe,
        tryFfmpegExtract: false,
        modalMediaProbe: async ({ logicalPath }) => {
          if (logicalPath.startsWith("voice/")) {
            return {
              path: logicalPath,
              ...MODAL_VOICE_PROBE,
            } as MediaProbeResult;
          }
          if (logicalPath.includes("clip1.mov")) {
            return {
              path: logicalPath,
              ...MODAL_CLIP_PROBE_A,
            } as MediaProbeResult;
          }
          return {
            path: logicalPath,
            ...MODAL_CLIP_PROBE_B,
          } as MediaProbeResult;
        },
      },
    );

    assert.equal(result.houseProject.sources.voice.length, 1);
    assert.equal(result.houseProject.sources.clips.length, 2);
    assert.equal(result.houseProject.sources.voice[0]!.mediaProbe?.width, undefined);
    assert.equal(result.houseProject.sources.clips[0]!.mediaProbe?.rotation, undefined);
    assert.ok(result.recipe.durationSec >= 11.5 && result.recipe.durationSec <= 14.5);
    assert.ok(result.houseProject.phrases.length >= 1);
    assert.equal(result.recipe.renderPreset, "soshl-house");
  });
});