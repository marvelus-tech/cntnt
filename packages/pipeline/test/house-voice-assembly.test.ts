import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyHouseVoiceAssemblyReport } from "../src/reel/houseVoiceAssembly.js";
import { parseHouseReelProject } from "@cntnt/edit-recipe";

const minimalHouse = () =>
  parseHouseReelProject({
    schemaVersion: "1.0.0",
    brand: { name: "S", handle: "@s" },
    sources: {
      voice: [{ id: "main", file: "v.wav" }],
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
        approved: false,
      },
    ],
  });

describe("applyHouseVoiceAssemblyReport", () => {
  it("stores assembly report and main voice process flags", () => {
    const project = minimalHouse();
    const next = applyHouseVoiceAssemblyReport(project, {
      stage4: true,
      stage5: true,
      stage6: true,
      durationSec: 12.5,
      whooshEnabled: true,
      whooshCount: 2,
      masterIntegratedLufs: -14,
      ebur128Ok: true,
    });
    assert.equal(next.audioAssembly?.stage4, true);
    assert.equal(next.audioAssembly?.stage6, true);
    assert.equal(next.audioAssembly?.masterIntegratedLufs, -14);
    assert.equal(next.audioAssembly?.whooshCount, 2);
    const main = next.sources.voice.find((v) => v.id === "main");
    assert.equal(main?.audioProcess?.stage4, true);
    assert.equal(main?.audioProcess?.whooshCount, 2);
  });
});