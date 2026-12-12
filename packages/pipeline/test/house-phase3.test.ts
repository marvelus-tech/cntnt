import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import { persistHouseProjectEdits, movePhraseInOrder } from "../src/reel/houseProjectPatch.js";
import { pairShotsToPhrases } from "../src/reel/pairShots.js";
import { prepareHouseReel } from "../src/reel/prepareHouseReel.js";
import type { TranscribeProvider } from "../src/reel/transcribe.js";

const fixtureProvider: TranscribeProvider = async (req) => ({
  takeId: req.takeId,
  model: "test-fixture",
  language: "en",
  stub: false,
  words: [
    { text: "Hook", start: 0.2, end: 0.5 },
    { text: "line", start: 0.55, end: 0.9 },
    { text: "body", start: 1.0, end: 1.4 },
  ],
});

describe("house pipeline phase 3", () => {
  it("pairs clips to phrase output spans", async () => {
    const prepared = await prepareHouseReel(
      {
        assets: [
          { name: "main.m4a", mime: "audio/mp4" },
          { name: "hook-sky.mov", mime: "video/quicktime" },
          { name: "walk.mov", mime: "video/quicktime" },
        ],
        brand: { name: "Acme", handle: "@acme" },
      },
      { transcribeProvider: fixtureProvider },
    );
    assert.ok(prepared.houseProject.shots.length >= 1);
    const hookShot = prepared.houseProject.shots.find((s) => s.type === "hook");
    assert.ok(hookShot);
    assert.equal(prepared.houseProject.sources.clips.length, 2);
  });

  it("persists phrase approve and reorder on recipe", () => {
    const base = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 12,
      width: 1080,
      height: 1920,
      renderPreset: "soshl-house",
      houseProject: {
        schemaVersion: "1.0.0",
        brand: {
          name: "A",
          handle: "@a",
          textColor: "#EFEAD8",
          accent: "#C8F55A",
          ink: "#10110E",
          fontMain: "Inter Black",
          fontContrast: "Instrument Serif Italic",
        },
        sources: {
          voice: [{ id: "main", file: "voice/main.m4a" }],
          clips: [],
          stills: [],
        },
        phrases: [
          {
            id: "p1",
            src: "main",
            s: 0,
            e: 1,
            gapAfter: 0,
            text: "one",
            kind: "hook",
            approved: false,
          },
          {
            id: "p2",
            src: "main",
            s: 1,
            e: 2,
            gapAfter: 0,
            text: "two",
            kind: "line",
            approved: false,
          },
        ],
        shots: [],
        captions: [],
        cutListApproved: false,
      },
      textLayers: [
        {
          id: "a",
          composition: "HookTypography",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "x" },
        },
      ],
      audio: { preset: "soshl_house_voice_v1" },
    });

    const reordered = movePhraseInOrder(base.houseProject!.phrases, "p2", "up");
    assert.equal(reordered[0]!.id, "p2");

    const persisted = persistHouseProjectEdits({
      recipe: base,
      phrases: reordered.map((p) =>
        p.id === "p1" ? { ...p, approved: true } : p,
      ),
    });
    assert.equal(persisted.houseProject.phrases[0]!.id, "p2");
    assert.equal(
      persisted.houseProject.phrases.find((p) => p.id === "p1")?.approved,
      true,
    );
    assert.equal(persisted.recipe.audio.preset, "soshl_house_voice_v1");
  });

  it("pairShotsToPhrases rotates b-roll", () => {
    const phrases = [
      {
        id: "h1",
        src: "main",
        s: 0,
        e: 1,
        gapAfter: 0,
        text: "hook",
        kind: "hook" as const,
        approved: false,
      },
      {
        id: "l1",
        src: "main",
        s: 1,
        e: 2,
        gapAfter: 0,
        text: "line",
        kind: "line" as const,
        approved: false,
      },
    ];
    const shots = pairShotsToPhrases(phrases, [
      { id: "C_hook", file: "a.mov", kind: "hook" },
      { id: "C2", file: "b.mov", kind: "broll" },
    ]);
    assert.equal(shots[0]!.type, "hook");
    assert.ok(shots.some((s) => s.type === "vid"));
  });
});