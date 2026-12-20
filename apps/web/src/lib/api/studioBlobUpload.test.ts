import { describe, expect, it } from "vitest";
import { shouldBlobUploadMedia } from "./studioBlobUpload";

function file(name: string, type: string, size = 1024) {
  return new File([new Uint8Array(size)], name, { type });
}

describe("shouldBlobUploadMedia", () => {
  it("routes all reel media through blob when signed in", () => {
    expect(shouldBlobUploadMedia(file("a.wav", "audio/wav"), true)).toBe(true);
    expect(shouldBlobUploadMedia(file("v.mov", "video/quicktime", 1e7), true)).toBe(
      true,
    );
    expect(shouldBlobUploadMedia(file("s.png", "image/png"), true)).toBe(true);
  });

  it("does not use blob when guest", () => {
    expect(shouldBlobUploadMedia(file("a.wav", "audio/wav"), false)).toBe(false);
    expect(shouldBlobUploadMedia(file("v.mov", "video/quicktime", 1e7), false)).toBe(
      false,
    );
  });
});