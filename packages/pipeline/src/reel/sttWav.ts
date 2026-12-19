/** 16 kHz mono PCM WAV for xAI STT (browser or worker). */

export const STT_WAV_SAMPLE_RATE = 16_000;

/** Linear interpolation resample of mono float32 samples. */
export function resampleMonoLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate <= 0 || toRate <= 0 || samples.length === 0) {
    return new Float32Array(0);
  }
  if (fromRate === toRate) {
    return samples.slice();
  }
  const outLen = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const out = new Float32Array(outLen);
  const ratio = fromRate / toRate;
  for (let i = 0; i < outLen; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = samples[idx] ?? 0;
    const b = samples[Math.min(idx + 1, samples.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Mix interleaved or per-channel float32 into mono. */
export function mixChannelsToMono(
  channelData: ReadonlyArray<Float32Array>,
): Float32Array {
  if (channelData.length === 0) return new Float32Array(0);
  if (channelData.length === 1) return channelData[0]!.slice();
  const len = channelData[0]!.length;
  const out = new Float32Array(len);
  const n = channelData.length;
  for (let c = 0; c < n; c += 1) {
    const ch = channelData[c]!;
    for (let i = 0; i < len; i += 1) {
      out[i]! += ch[i]! / n;
    }
  }
  return out;
}

/** RIFF WAV, 16-bit PCM mono. */
export function encodeMonoPcm16Wav(
  samples: Float32Array,
  sampleRate: number,
): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]!));
    const s = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, Math.round(s), true);
    offset += 2;
  }
  return new Uint8Array(buf);
}

export function isBrowserSuppliedSttWav(bytes: Buffer | Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  );
}