import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mediaProbeSchema, parseHouseReelProject } from "../src/houseReel.js";

describe("mediaProbe JSON null from Modal probe_media_web", () => {
  it("accepts audio probe with null video-only fields", () => {
    const parsed = mediaProbeSchema.parse({
      codec: "mp3",
      width: null,
      height: null,
      rotation: null,
      fps: null,
      durationSec: 13.42,
      audioSampleRate: 44100,
      audioChannels: 1,
      audioStreamCount: 1,
      probeSource: "ffprobe",
    });
    assert.equal(parsed.codec, "mp3");
    assert.equal(parsed.width, undefined);
    assert.equal(parsed.rotation, undefined);
    assert.equal(parsed.durationSec, 13.42);
  });

  it("accepts video probe with rotation null", () => {
    const parsed = mediaProbeSchema.parse({
      codec: "hevc",
      width: 1920,
      height: 1080,
      rotation: null,
      fps: 29.97,
      durationSec: 6.5,
      probeSource: "ffprobe",
    });
    assert.equal(parsed.rotation, undefined);
    assert.equal(parsed.width, 1920);
  });

  it("parses house project with Modal-null probes on voice and clips", () => {
    const project = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "house_test",
      brand: { name: "R33L", handle: "@r33l" },
      sources: {
        voice: [
          {
            id: "main",
            file: "voice/voiceover-spoken.mp3",
            mediaProbe: {
              codec: "mp3",
              width: null,
              height: null,
              rotation: null,
              fps: null,
              durationSec: 13.42,
              audioSampleRate: 44100,
              audioChannels: 1,
              audioStreamCount: 1,
              probeSource: "ffprobe",
            },
          },
        ],
        clips: [
          {
            id: "clip1",
            file: "broll/clip1.mov",
            kind: "broll",
            mediaProbe: {
              codec: "hevc",
              width: 1920,
              height: 1080,
              rotation: null,
              fps: 30,
              durationSec: 8,
              probeSource: "ffprobe",
            },
          },
          {
            id: "clip2",
            file: "broll/clip2.mov",
            kind: "broll",
            mediaProbe: {
              codec: "hevc",
              width: 1080,
              height: 1920,
              rotation: null,
              fps: 30,
              durationSec: 7,
              probeSource: "ffprobe",
            },
          },
        ],
        stills: [],
      },
      phrases: [
        {
          id: "p01",
          src: "main",
          s: 0,
          e: 3,
          gapAfter: 0.3,
          text: "Hook line",
          kind: "hook",
          approved: true,
        },
        {
          id: "p02",
          src: "main",
          s: 3,
          e: 11,
          gapAfter: 0.35,
          text: "Body line",
          kind: "line",
          approved: true,
        },
        {
          id: "p03",
          src: "main",
          s: 11,
          e: 13.2,
          gapAfter: 0,
          text: "Outro",
          kind: "outro",
          approved: true,
        },
      ],
      shots: [],
      hook: { clip: "clip1", in: 0, out: 4, hookEnd: 4 },
      endCard: { start: 12, hold: 1.2 },
      captions: [],
      whooshEnabled: true,
      sfx: { whoosh: true, cuts: [] },
      cutListApproved: false,
      exportProfile: { tier: "master" },
    });
    assert.equal(project.sources.voice[0]!.mediaProbe?.codec, "mp3");
    assert.equal(project.sources.voice[0]!.mediaProbe?.width, undefined);
    assert.equal(project.sources.clips[0]!.mediaProbe?.rotation, undefined);
    assert.ok(project.phrases.length === 3);
  });
});