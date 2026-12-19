import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  STT_WAV_SAMPLE_RATE,
  encodeMonoPcm16Wav,
  resampleMonoLinear,
} from "../src/reel/sttWav.js";

describe("sttWav encode", () => {
  it("resamples toward 16 kHz", () => {
    const src = new Float32Array(48_000);
    for (let i = 0; i < src.length; i += 1) {
      src[i] = Math.sin((2 * Math.PI * 440 * i) / 48_000);
    }
    const out = resampleMonoLinear(src, 48_000, STT_WAV_SAMPLE_RATE);
    assert.equal(out.length, 16_000);
  });

  it("writes a valid mono 16-bit WAV header", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 0.25]);
    const wav = encodeMonoPcm16Wav(samples, STT_WAV_SAMPLE_RATE);
    assert.ok(wav.length > 44);
    assert.equal(String.fromCharCode(wav[0]!, wav[1]!, wav[2]!, wav[3]!), "RIFF");
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    assert.equal(view.getUint16(22, true), 1);
    assert.equal(view.getUint32(24, true), STT_WAV_SAMPLE_RATE);
    assert.equal(view.getUint16(34, true), 16);
  });
});