import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isEbmlWebm,
  webmContainerHasVideoTrack,
  webmContainerIsOpusOnly,
} from "../src/reel/webmSniff.js";

describe("webmSniff", () => {
  it("detects EBML magic", () => {
    const buf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0]);
    assert.equal(isEbmlWebm(buf), true);
    assert.equal(webmContainerHasVideoTrack(buf), false);
  });

  it("detects H.264 video codec marker", () => {
    const buf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);
    assert.equal(webmContainerHasVideoTrack(buf), true);
  });

  it("detects opus-only webm", () => {
    const buf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("A_OPUS", "ascii"),
    ]);
    assert.equal(webmContainerIsOpusOnly(buf), true);
    assert.equal(webmContainerHasVideoTrack(buf), false);
  });
});