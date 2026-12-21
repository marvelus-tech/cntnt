import { describe, expect, it } from "vitest";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import {
  fileMatchesHouseClip,
  houseClipBasename,
  resolveStudioPreviewHttpsSource,
  resolveStudioPreviewVideoUrl,
  studioClipNeedsPreviewProxy,
} from "./studioPreviewVideo";

describe("studioPreviewVideo", () => {
  it("parses house clip basenames", () => {
    expect(houseClipBasename("broll/clip_0_ScreenRecording.mov")).toBe(
      "ScreenRecording.mov",
    );
  });

  it("matches uploaded file to house clip path", () => {
    const file = new File([], "ScreenRecording.mov", { type: "video/quicktime" });
    expect(
      fileMatchesHouseClip(file, "broll/clip_0_ScreenRecording.mov"),
    ).toBe(true);
  });

  it("flags prepared .mov house clips for preview-proxy", () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 8,
      width: 1080,
      height: 1920,
      textLayers: [
        {
          id: "a",
          composition: "BottomCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "x" },
        },
      ],
      audio: { preset: "reel_hook_v1" },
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
          clips: [
            {
              id: "c1",
              file: "broll/clip_0_screen.mov",
              kind: "screen",
              mediaProbe: { codec: "h264", width: 1080, height: 1920 },
            },
          ],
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
        ],
        shots: [],
        captions: [],
        cutListApproved: false,
      },
    });
    expect(
      studioClipNeedsPreviewProxy({
        recipe,
        httpsSource: "https://blob.example/clip.mov",
        candidateUrl: "https://blob.example/clip.mov",
      }),
    ).toBe(true);
  });

  it("resolves HTTPS from houseSourceUrls after voice-only Make reel prepare", () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 8,
      width: 1080,
      height: 1920,
      houseSourceUrls: {
        "voice/voice_0_iphone.mov":
          "https://abc.public.blob.vercel-storage.com/iphone.mov",
      },
      textLayers: [
        {
          id: "a",
          composition: "BottomCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "x" },
        },
      ],
      audio: { preset: "reel_hook_v1" },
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
          voice: [{ id: "main", file: "voice/voice_0_iphone.mov" }],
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
        ],
        shots: [],
        captions: [],
        cutListApproved: false,
      },
    });
    const file = new File([], "iphone.mov", { type: "video/quicktime" });
    expect(
      resolveStudioPreviewHttpsSource({
        recipe,
        mediaFiles: [file],
      }),
    ).toBe("https://abc.public.blob.vercel-storage.com/iphone.mov");
    expect(
      studioClipNeedsPreviewProxy({
        recipe,
        httpsSource: "https://abc.public.blob.vercel-storage.com/iphone.mov",
        candidateUrl: "blob:local",
      }),
    ).toBe(true);
  });

  it("resolves HTTPS from recipe videoSource", () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 8,
      width: 1080,
      height: 1920,
      videoSource: {
        url: "https://abc.public.blob.vercel-storage.com/v.mov",
        inPointSec: 0,
      },
      textLayers: [
        {
          id: "a",
          composition: "BottomCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "x" },
        },
      ],
      audio: { preset: "reel_hook_v1" },
    });
    expect(
      resolveStudioPreviewVideoUrl({ recipe, mediaFiles: [] })?.startsWith(
        "https://",
      ),
    ).toBe(true);
  });
});