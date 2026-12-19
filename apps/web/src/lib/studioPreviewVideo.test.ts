import { describe, expect, it } from "vitest";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import {
  fileMatchesHouseClip,
  houseClipBasename,
  resolveStudioPreviewVideoUrl,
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