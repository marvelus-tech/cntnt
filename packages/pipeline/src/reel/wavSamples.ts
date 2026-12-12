/** Decode mono PCM WAV (s16le or f32le) for energy analysis. */
export function decodeMonoWavToFloat32(
  buf: Buffer,
): { samples: Float32Array; sampleRate: number } | undefined {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF") {
    return undefined;
  }
  let offset = 12;
  let sampleRate = 48_000;
  let audioFormat = 1;
  let numChannels = 1;
  let bitsPerSample = 16;
  let dataOffset = 0;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    if (id === "fmt ") {
      audioFormat = buf.readUInt16LE(chunkStart);
      numChannels = buf.readUInt16LE(chunkStart + 2);
      sampleRate = buf.readUInt32LE(chunkStart + 4);
      bitsPerSample = buf.readUInt16LE(chunkStart + 14);
    } else if (id === "data") {
      dataOffset = chunkStart;
      dataSize = size;
    }
    offset = chunkStart + size + (size % 2);
  }

  if (!dataOffset || dataSize < 2 || numChannels < 1) return undefined;
  const channels = numChannels;
  const frameBytes =
    bitsPerSample === 32 && audioFormat === 3
      ? 4 * channels
      : bitsPerSample === 16 && audioFormat === 1
        ? 2 * channels
        : 0;
  if (!frameBytes) return undefined;

  const frames = Math.floor(dataSize / frameBytes);
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const base = dataOffset + i * frameBytes;
    let v = 0;
    if (bitsPerSample === 16) {
      v = buf.readInt16LE(base) / 32768;
    } else {
      v = buf.readFloatLE(base);
    }
    samples[i] = v;
  }
  return { samples, sampleRate };
}