import type { MediaProbeResult } from "./mediaIngest.js";
import { decodeMonoWavToFloat32 } from "./wavSamples.js";

/** Mono PCM WAV length in seconds (browser/STT or extracted take). */
export function durationSecFromWavBytes(buf: Buffer | undefined): number | undefined {
  if (!buf?.length) return undefined;
  const decoded = decodeMonoWavToFloat32(buf);
  if (!decoded?.sampleRate || decoded.samples.length <= 0) return undefined;
  const sec = decoded.samples.length / decoded.sampleRate;
  if (!Number.isFinite(sec) || sec <= 0) return undefined;
  return Math.round(sec * 1000) / 1000;
}

/**
 * Never persist guessed `infer` voice duration when a real WAV length or ffprobe exists.
 */
export function enrichVoiceMediaProbe(
  probe: MediaProbeResult,
  wavBytes: Buffer | undefined,
): MediaProbeResult {
  const fromWav = durationSecFromWavBytes(wavBytes);
  if (probe.probeSource === "ffprobe") {
    if (fromWav != null && probe.durationSec != null && fromWav < probe.durationSec * 0.98) {
      return { ...probe, durationSec: fromWav };
    }
    return probe;
  }
  if (fromWav != null) {
    return {
      ...probe,
      durationSec: fromWav,
      probeSource: "ffprobe",
    };
  }
  if (probe.probeSource === "infer") {
    const { durationSec: _drop, ...rest } = probe;
    void _drop;
    return rest;
  }
  return probe;
}