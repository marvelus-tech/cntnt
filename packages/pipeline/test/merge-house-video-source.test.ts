import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEditRecipe, parseHouseReelProject } from "@cntnt/edit-recipe";
import {
  mergeHouseProjectIntoRecipe,
  videoSourceFromHouseClips,
  videoSourceFromHouseProject,
} from "../src/reel/mergeHouseRecipe.js";

describe("house clip videoSource for preview/export recipe", () => {
  it("uses promoted voice video URL when prepare ingests a lone clip (Make reel)", () => {
    const houseProject = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "house_voice_video",
      styleFlavor: "soshl-house-default",
      brand: {
        name: "R33L",
        handle: "@r33l",
        textColor: "#EFEAD8",
        accent: "#C8F55A",
        ink: "#10110E",
      },
      sources: {
        voice: [{ id: "main", file: "voice/voice_0_iphone.mov" }],
        clips: [],
        stills: [],
      },
      phrases: [
        {
          id: "p01",
          src: "main",
          s: 0,
          e: 2,
          text: "hi",
          words: [0, 1],
          kind: "hook",
        },
      ],
      shots: [],
      captions: [],
    });

    const urls = new Map([
      [
        "voice/voice_0_iphone.mov",
        "https://abc.public.blob.vercel-storage.com/iphone.mov",
      ],
    ]);

    const videoSource = videoSourceFromHouseProject(houseProject, urls);
    assert.equal(
      videoSource?.url,
      "https://abc.public.blob.vercel-storage.com/iphone.mov",
    );
  });

  it("prefers screen clip blob URL", () => {
    const houseProject = parseHouseReelProject({
      schemaVersion: "1.0.0",
      id: "house_test",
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
        clips: [
          {
            id: "C1",
            file: "broll/clip_0_screen.mov",
            kind: "screen",
          },
        ],
        stills: [],
      },
      phrases: [
        {
          id: "p01",
          src: "main",
          s: 0,
          e: 2,
          text: "hi",
          words: [0, 1],
          kind: "hook",
        },
      ],
      shots: [],
      captions: [],
    });

    const urls = new Map([
      [
        "broll/clip_0_screen.mov",
        "https://abc.public.blob.vercel-storage.com/screen.mov",
      ],
    ]);

    const videoSource = videoSourceFromHouseClips(houseProject, urls);
    assert.equal(
      videoSource?.url,
      "https://abc.public.blob.vercel-storage.com/screen.mov",
    );

    const base = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 8,
      width: 1080,
      height: 1920,
      renderPreset: "soshl-house",
      textLayers: [
        {
          id: "hook-kinetic",
          composition: "HouseKineticCaption",
          zIndex: 10,
          startSec: 0,
          endSec: 3,
          behindSubject: false,
          props: {
            words: [{ text: "hi", kind: "sans" }],
            color: "#EFEAD8",
            accentColor: "#C8F55A",
            baseFontSize: 100,
            appearSec: 0.1,
          },
        },
      ],
      audio: { preset: "soshl_house_voice_v2" },
    });

    const merged = mergeHouseProjectIntoRecipe(base, houseProject, {
      clipSourceUrls: urls,
    });
    assert.equal(
      merged.videoSource?.url,
      "https://abc.public.blob.vercel-storage.com/screen.mov",
    );
  });
});