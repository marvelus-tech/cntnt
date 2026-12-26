import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampShotsToClipProbe } from "../src/reel/clampShotsToClipProbe.js";

describe("clampShotsToClipProbe", () => {
  it("clamps ss and span to probed clip duration", () => {
    const clips = [
      {
        id: "C2",
        file: "broll/clip_2_C2.mov",
        kind: "broll" as const,
        mediaProbe: {
          path: "broll/clip_2_C2.mov",
          codec: "hevc",
          durationSec: 7.95,
          probeSource: "ffprobe" as const,
        },
      },
    ];
    const shots = [
      {
        t0: 6,
        t1: 12,
        type: "vid" as const,
        clip: "C2",
        ss: 7.5,
        z0: 1.05,
        z1: 1.1,
        scr: 0.62,
        phraseIds: ["p2"],
        rationale: "test",
      },
    ];
    const out = clampShotsToClipProbe(shots, clips);
    const span = out[0]!.t1 - out[0]!.t0;
    const ss = out[0]!.ss ?? 0;
    assert.ok(ss < 7.5);
    assert.ok(span >= 5);
    assert.ok(ss + span <= 7.96);
  });
});