import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildHouseVoiceAssemblyPhrases,
  houseWhooshCutTimes,
  houseWhooshEnabled,
} from "../src/houseAudioAssembly.js";
import type { HouseReelProject, PhraseEdl } from "../src/houseReel.js";

const samplePhrases: PhraseEdl[] = [
  {
    id: "p1",
    src: "main",
    s: 0,
    e: 1,
    gapAfter: 0.1,
    text: "one",
    kind: "hook",
    approved: false,
  },
  {
    id: "p2",
    src: "main",
    s: 1.2,
    e: 2.5,
    gapAfter: 0,
    text: "two",
    kind: "line",
    approved: false,
  },
];

describe("house audio assembly helpers", () => {
  it("computes whoosh cuts at phrase boundaries", () => {
    const cuts = houseWhooshCutTimes(samplePhrases);
    assert.equal(cuts.length, 1);
    assert.ok(cuts[0]! > 0.9);
  });

  it("respects whooshEnabled on project", () => {
    const base = {
      whooshEnabled: false,
      sfx: { whoosh: true, cuts: [] },
    } as Pick<HouseReelProject, "whooshEnabled" | "sfx">;
    assert.equal(houseWhooshEnabled(base as HouseReelProject), false);
  });

  it("maps phrases to assembly payload rows", () => {
    const rows = buildHouseVoiceAssemblyPhrases(samplePhrases);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.takeId, "main");
    assert.ok(rows[1]!.outEnd > rows[0]!.outEnd);
  });
});