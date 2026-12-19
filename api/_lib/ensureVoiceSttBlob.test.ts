import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isVoiceAssetForStt } from "./ensureVoiceSttBlob.js";

describe("isVoiceAssetForStt", () => {
  it("matches voiceover-smoke.webm", () => {
    assert.equal(
      isVoiceAssetForStt({ name: "voiceover-smoke.webm", mime: "application/octet-stream" }),
      true,
    );
  });

  it("ignores screen video", () => {
    assert.equal(
      isVoiceAssetForStt({ name: "ScreenRecording.mov", mime: "video/quicktime" }),
      false,
    );
  });
});