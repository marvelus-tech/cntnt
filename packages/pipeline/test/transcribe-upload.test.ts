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

  it("uses audio/webm for opus-only voiceover when client mime is video", () => {
    const buf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("A_OPUS", "ascii"),
    ]);
    const meta = inferTranscribeUploadMeta(
      buf,
      "voice/voiceover-smoke.webm",
      "video/webm",
    );
    assert.equal(meta.mime, "audio/webm");
    assert.equal(meta.filename, "audio.webm");
  });

  it("uses video/webm for ffmpeg voice when client mime is video and codec string is absent", () => {
    const buf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
    const meta = inferTranscribeUploadMeta(
      buf,
      "voice/voiceover-smoke.webm",
      "video/webm",
    );
    assert.equal(meta.mime, "video/webm");
    assert.equal(meta.filename, "voice.webm");
  });

  it("uses video/webm for H.264-in-WebM smoke voiceover", () => {
    const buf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from("V_MPEG4/ISO/AVC", "ascii"),
    ]);
    const meta = inferTranscribeUploadMeta(
      buf,
      "voice/voiceover-smoke.webm",
      "video/webm",
    );
    assert.equal(meta.mime, "video/webm");
    assert.equal(meta.filename, "voice.webm");
  });

  it("uses video/webm for non-voice webm when client mime is video", () => {
    const buf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
    const meta = inferTranscribeUploadMeta(
      buf,
      "clips/screen-take.webm",
      "video/webm",
    );
    assert.equal(meta.mime, "video/webm");
    assert.equal(meta.filename, "voice.webm");
  });

  it("falls back to path extension for MP4 container", () => {
    const buf = Buffer.alloc(12);
    buf.write("????ftyp", 0);
    const meta = inferTranscribeUploadMeta(buf, "voice/main.m4a");
    assert.equal(meta.mime, "audio/mp4");
    assert.equal(meta.filename, "audio.m4a");
  });

  it("detects MOV quicktime container for screen+audio tracks", () => {
    const buf = Buffer.alloc(12);
    buf.writeUInt32BE(0, 0);
    buf.write("ftyp", 4);
    const meta = inferTranscribeUploadMeta(buf, "voice/main-take.mov");
    assert.equal(meta.mime, "video/quicktime");
    assert.equal(meta.filename, "video.mov");
  });
});

describe("buildStubPipelineNotice", () => {
  it("explains missing transcription in plain language", () => {
    const msg = buildStubPipelineNotice({
      stubPipeline: true,
      transcribe: [{ takeId: "main", model: "stub-medium.en", stub: true }],
    });
    assert.match(msg ?? "", /placeholder words/i);
    assert.doesNotMatch(msg ?? "", /XAI_API_KEY/);
  });

  it("returns null when not stubbed", () => {
    assert.equal(
      buildStubPipelineNotice({
        stubPipeline: false,
        transcribe: [{ takeId: "main", model: "xai-stt", stub: false }],
      }),
      null,
    );
  });

  it("explains missing audio bytes after blob prepare", () => {
    const msg = buildStubPipelineNotice({
      stubPipeline: true,
      transcribe: [{ takeId: "main", model: "xai-stub-no-audio", stub: true }],
    });
    assert.match(msg ?? "", /no audio bytes|finished uploading/i);
  });
});