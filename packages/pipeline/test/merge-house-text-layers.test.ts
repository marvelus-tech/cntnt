import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEditRecipe, parseHouseReelProject } from "@cntnt/edit-recipe";
import { mergeHouseProjectIntoRecipe } from "../src/reel/mergeHouseRecipe.js";

describe("mergeHouseProjectIntoRecipe textLayers", () => {
  it("replaces brief LLM layers with kinetic layers from every caption block", () => {
    const houseProject = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "house_captions",
      styleFlavor: "soshl-house-default",
      brand: {
        name: "R33L",
        handle: "@r33l",
        textColor: "#EFEAD8",
        accent: "#C8F55A",
        ink: "#10110E",
      },
      sources: {
        voice: [{ id: "main", file: "voice/main.webm" }],
        clips: [],
        stills: [],
      },
      phrases: [
        {
          id: "p01",
          src: "main",
          s: 0,
          e: 2,
          text: "spoken hook",
          words: [0, 2],
          kind: "hook",
        },
        {
          id: "p02",
          src: "main",
          s: 2,
          e: 4,
          text: "spoken body",
          words: [2, 4],
          kind: "line",
        },
      ],
      shots: [],
      captions: [
        {
          t0: 0,
          t1: 2.2,
          y: 360,
          box: false,
          lines: [
            [
              {
                text: "SPOKEN",
                at: -0.3,
                kind: "B",
                size: 152,
                color: "cream",
              },
              {
                text: "HOOK",
                at: 0.5,
                kind: "accent",
                size: 240,
                color: "accent",
              },
            ],
          ],
        },
        {
          t0: 2.2,
          t1: 4.5,
          y: 250,
          box: false,
          lines: [
            [
              {
                text: "BODY",
                at: 2.2,
                kind: "B",
                size: 152,
                color: "cream",
              },
              {
                text: "LINE",
                at: 2.8,
                kind: "accent",
                size: 240,
                color: "accent",
              },
            ],
          ],
        },
      ],
      endCard: { start: 4, hold: 1.1 },
    });

    const briefRecipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "brief draft",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 12,
      width: 1080,
      height: 1920,
      renderPreset: "soshl-house",
      textLayers: [
        {
          id: "hook-kinetic",
          composition: "HouseKineticCaption",
          zIndex: 10,
          startSec: 0,
          endSec: 4.5,
          behindSubject: false,
          props: {
            words: [
              { text: "Your", kind: "sans" },
              { text: "brief", kind: "punch" },
              { text: "hook", kind: "sans" },
            ],
            color: "#EFEAD8",
            accentColor: "#C8F55A",
            baseFontSize: 120,
            appearSec: 0.16,
          },
        },
        {
          id: "cap-1",
          composition: "BottomCaption",
          zIndex: 12,
          startSec: 1,
          endSec: 10,
          behindSubject: false,
          props: {
            text: "Brief placeholder caption from generate step",
            highlightWord: "reel",
            highlightColor: "#C8F55A",
            color: "#EFEAD8",
          },
        },
        {
          id: "end-card",
          composition: "EndCard",
          zIndex: 20,
          startSec: 10,
          endSec: 12,
          behindSubject: false,
          props: {
            brandName: "R33L",
            handle: "@r33l",
            textColor: "#EFEAD8",
            accentColor: "#C8F55A",
            inkColor: "#10110E",
          },
        },
      ],
      audio: { preset: "soshl_house_voice_v2" },
    });

    const merged = mergeHouseProjectIntoRecipe(briefRecipe, houseProject);

    assert.equal(
      merged.textLayers.some((l) => l.composition === "BottomCaption"),
      false,
      "brief BottomCaption must be removed",
    );
    const kinetic = merged.textLayers.filter(
      (l) => l.composition === "HouseKineticCaption",
    );
    assert.equal(kinetic.length, 2);
    assert.equal(kinetic[0]!.id, "hook-kinetic");
    assert.deepEqual(kinetic[0]!.props.words, [
      { text: "SPOKEN", kind: "sans" },
      { text: "HOOK", kind: "punch" },
    ]);
    assert.equal(kinetic[1]!.id, "house-kinetic-2");
    assert.deepEqual(kinetic[1]!.props.words, [
      { text: "BODY", kind: "sans" },
      { text: "LINE", kind: "punch" },
    ]);
  });
});