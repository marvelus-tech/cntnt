import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainVoiceProbeDurationSec } from "../src/reel/houseExportDuration.js";
import { resolveHouseRecipeDurationSec } from "../src/reel/houseExportDuration.js";
import {
  durationSecFromWavBytes,
  enrichVoiceMediaProbe,
} from "../src/reel/voiceProbeDuration.js";
import { inferProbeFromPath } from "../src/reel/mediaIngest.js";
import type { PhraseEdl } from "@cntnt/edit-recipe";
import { parseHouseReelProject } from "@cntnt/edit-recipe";

const shortPhrases: PhraseEdl[] = [
  {
    id: "p1",
    src: "main",
    s: 0,
    e: 3,
    gapAfter: 0.2,
    text: "hook",
    kind: "hook",
    approved: true,
  },
  {
    id: "p2",
    src: "main",
    s: 3.2,
    e: 9,
    gapAfter: 0.15,
    text: "body",
    kind: "line",
    approved: true,
  },
];

describe("voice probe duration", () => {
  it("ignores infer voice probe for export clock", () => {
    const house = parseHouseReelProject({
      schemaVersion: "1.0.0",
      brand: {
        name: "R",
        handle: "@r",
        textColor: "#fff",
        accent: "#0f0",
        ink: "#000",
      },
      sources: {
        voice: [
          {
            id: "main",
            file: "voice/main.m4a",
            mediaProbe: { ...inferProbeFromPath("voice/main.m4a"), durationSec: 60 },
          },
        ],
        clips: [],
        stills: [],
      },
      phrases: shortPhrases,
      shots: [],
      captions: [],
      cutListApproved: false,
    });
    assert.equal(mainVoiceProbeDurationSec(house), undefined);
    const fromPhrases = resolveHouseRecipeDurationSec(shortPhrases);
    assert.equal(
      resolveHouseRecipeDurationSec(
        shortPhrases,
        mainVoiceProbeDurationSec(house),
      ),
      fromPhrases,
    );
  });

  it("uses WAV byte length over infer when ffprobe failed", () => {
    const infer = inferProbeFromPath("voice/main.m4a");
    const sr = 48_000;
    const sec = 12;
    const frames = sr * sec;
    const data = Buffer.alloc(frames * 2);
    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + data.length, 4);
    header.write("WAVE", 8);
    header.write("fmt ", 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sr, 24);
    header.writeUInt32LE(sr * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write("data", 36);
    header.writeUInt32LE(data.length, 40);
    const wav = Buffer.concat([header, data]);
    assert.ok(Math.abs((durationSecFromWavBytes(wav) ?? 0) - sec) < 0.01);
    const enriched = enrichVoiceMediaProbe(infer, wav);
    assert.equal(enriched.probeSource, "ffprobe");
    assert.ok((enriched.durationSec ?? 0) >= 11.9);
    assert.ok((enriched.durationSec ?? 0) <= 12.1);
  });
});