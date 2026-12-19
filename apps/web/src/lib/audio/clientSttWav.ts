import {
  STT_WAV_SAMPLE_RATE,
  encodeMonoPcm16Wav,
  mixChannelsToMono,
  resampleMonoLinear,
} from "@cntnt/pipeline";

/** Decode voice blob in-browser → 16 kHz mono WAV for xAI STT (primary caption path). */
export async function encodeClientSttWavFromFile(
  file: Blob,
): Promise<Uint8Array | null> {
  if (typeof AudioContext === "undefined") return null;
  const ctx = new AudioContext();
  try {
    const arrayBuf = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const channels: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c += 1) {
      channels.push(decoded.getChannelData(c));
    }
    const mono = mixChannelsToMono(channels);
    const resampled = resampleMonoLinear(
      mono,
      decoded.sampleRate,
      STT_WAV_SAMPLE_RATE,
    );
    return encodeMonoPcm16Wav(resampled, STT_WAV_SAMPLE_RATE);
  } catch {
    return null;
  } finally {
    await ctx.close();
  }
}

export async function encodeClientSttWavBase64(
  file: Blob,
): Promise<string | undefined> {
  const wav = await encodeClientSttWavFromFile(file);
  if (!wav?.length) return undefined;
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < wav.length; i += chunk) {
    binary += String.fromCharCode(...wav.subarray(i, i + chunk));
  }
  return btoa(binary);
}