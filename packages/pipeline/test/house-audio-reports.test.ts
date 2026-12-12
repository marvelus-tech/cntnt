import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseHouseReelProject } from "@cntnt/edit-recipe";
import { applyHouseVoiceAudioReports } from "../src/reel/houseVoiceAudioReports.js";

describe("house voice audio reports", () => {
  it("merges stage flags onto voice rows", () => {
    const base = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "p1",
      styleFlavor: "x",
      brand: { name: "A", handle: "@a" },
      sources: {
        voice: [
          { id: "main", file: "voice/a.m4a" },
          { id: "outro", file: "voice/b.m4a" },
        ],
        clips: [],
        stills: [],
      },
      phrases: [
        {
          id: "p1",
          src: "main",
          s: 0,
          e: 1,
          text: "hi",
          kind: "line",
        },
      ],
      shots: [],
      captions: [],
    });

    const merged = applyHouseVoiceAudioReports(base, [
      { takeId: "main", stage1: true, stage2: true, stage3: true },
      { takeId: "outro", stage2: true, stage3: true, outroBandErrorDb: 1.0 },
    ]);

    assert.equal(merged.sources.voice[0]?.audioProcess?.stage3, true);
    assert.equal(merged.sources.voice[1]?.audioProcess?.outroBandErrorDb, 1.0);
  });

  it("merges stage 6 master metrics on main", () => {
    const base = parseHouseReelProject({
      schemaVersion: "1.0.0",
      brand: { name: "A", handle: "@a" },
      sources: { voice: [{ id: "main", file: "v.wav" }], clips: [], stills: [] },
      phrases: [
        { id: "p1", src: "main", s: 0, e: 1, text: "hi", kind: "line" },
      ],
    });
    const merged = applyHouseVoiceAudioReports(base, [
      {
        takeId: "main",
        stage6: true,
        masterIntegratedLufs: -14,
        ebur128Ok: true,
      },
    ]);
    assert.equal(merged.sources.voice[0]?.audioProcess?.stage6, true);
    assert.equal(merged.sources.voice[0]?.audioProcess?.masterIntegratedLufs, -14);
  });
});