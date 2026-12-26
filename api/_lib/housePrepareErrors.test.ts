import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ZodError, z } from "zod";
import { mediaProbeSchema } from "@cntnt/edit-recipe";
import { formatHousePrepareError } from "./housePrepareErrors.js";

describe("formatHousePrepareError", () => {
  it("maps mediaProbe Zod issues to a friendly message", () => {
    let caught: ZodError | undefined;
    try {
      mediaProbeSchema.parse({
        codec: "mp3",
        width: "nope",
      });
    } catch (e) {
      caught = e as ZodError;
    }
    assert.ok(caught instanceof ZodError);
    const msg = formatHousePrepareError(caught);
    assert.match(msg, /metadata|upload/i);
    assert.doesNotMatch(msg, /invalid_type/);
  });

  it("maps raw Zod JSON error strings", () => {
    const msg = formatHousePrepareError(
      new Error(
        '[{"code":"invalid_type","expected":"number","received":"null","path":["sources","voice",0,"mediaProbe","width"]}]',
      ),
    );
    assert.match(msg, /metadata|upload/i);
  });
});

describe("mediaProbeSchema null regression (API bundle)", () => {
  it("accepts Modal-null voice and clip probes used in house prepare", () => {
    const voice = mediaProbeSchema.parse({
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
    const clip = mediaProbeSchema.parse({
      codec: "hevc",
      width: 1920,
      height: 1080,
      rotation: null,
      fps: 30,
      durationSec: 8,
      probeSource: "ffprobe",
    });
    assert.equal(voice.width, undefined);
    assert.equal(clip.rotation, undefined);
    const nested = z
      .object({
        sources: z.object({
          voice: z.array(z.object({ mediaProbe: mediaProbeSchema })),
        }),
      })
      .parse({
        sources: { voice: [{ mediaProbe: { codec: "mp3", rotation: null } }] },
      });
    assert.equal(nested.sources.voice[0]!.mediaProbe.rotation, undefined);
  });
});