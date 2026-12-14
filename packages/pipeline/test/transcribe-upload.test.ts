import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inferTranscribeUploadMeta } from "../src/reel/transcribeUpload.js";
import { buildStubPipelineNotice } from "../src/reel/stubPipelineNotice.js";

describe("inferTranscribeUploadMeta", () => {
  it("detects WAV headers", () => {
    const buf = Buffer.alloc(16);
    buf.write("RIFF", 0);
    buf.write("WAVE", 8);
    const meta = inferTranscribeUploadMeta(buf);
    assert.equal(meta.mime, "audio/wav");
    assert.equal(meta.filename, "audio.wav");
  });

  it("uses webm EBML magic", () => {
    const buf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
    const meta = inferTranscribeUploadMeta(buf, "voice/voiceover.webm");
    assert.equal(meta.mime, "audio/webm");
    assert.equal(meta.filename, "audio.webm");
  });

  it("falls back to path extension for MP4 container", () => {
    const buf = Buffer.alloc(12);
    buf.write("????ftyp", 0);
    const meta = inferTranscribeUploadMeta(buf, "voice/main.m4a");
    assert.equal(meta.mime, "audio/mp4");
    assert.equal(meta.filename, "audio.m4a");
  });
});

describe("buildStubPipelineNotice", () => {
  it("explains missing xAI key", () => {
    const msg = buildStubPipelineNotice({
      stubPipeline: true,
      transcribe: [{ takeId: "main", model: "stub-medium.en", stub: true }],
    });
    assert.match(msg ?? "", /XAI_API_KEY/);
  });

  it("returns null when not stubbed", () => {
    assert.equal(
      buildStubPipelineNotice({
        stubPipeline: false,
        transcribe: [{ takeId: "main", model: "xai-whisper-large-v3", stub: false }],
      }),
      null,
    );
  });
});