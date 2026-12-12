import { describe, expect, it } from "vitest";
import { inferComposerOutputMode } from "./studioSourceFiles";

function file(name: string, type: string): File {
  return new File(["x"], name, { type });
}

describe("inferComposerOutputMode", () => {
  it("uses reel workflow when video or audio is present", () => {
    expect(inferComposerOutputMode([file("clip.mp4", "video/mp4")])).toBe(
      "video",
    );
    expect(inferComposerOutputMode([file("voice.m4a", "audio/mp4")])).toBe(
      "video",
    );
  });

  it("uses caption workflow for images and documents only", () => {
    expect(inferComposerOutputMode([file("still.png", "image/png")])).toBe(
      "image",
    );
    expect(inferComposerOutputMode([file("notes.md", "text/markdown")])).toBe(
      "image",
    );
  });
});