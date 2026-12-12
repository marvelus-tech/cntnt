/**
 * Energy-based speech regions (reference docs/reel-house-reference.md §6).
 * Whisper labels regions; cut points should prefer these boundaries over word times.
 */

export interface EnergyRegion {
  startSec: number;
  endSec: number;
  peakDb: number;
}

export interface EnergyRegionOptions {
  windowMs?: number;
  hopMs?: number;
  /** Frames above this RMS (dB) count as speech. */
  thresholdDb?: number;
  /** Merge regions separated by less than this gap. */
  minGapSec?: number;
  /** Drop regions shorter than this. */
  minDurationSec?: number;
}

function rmsDb(samples: Float32Array, start: number, end: number): number {
  let sum = 0;
  const n = end - start;
  if (n <= 0) return -120;
  for (let i = start; i < end; i++) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / n);
  return 20 * Math.log10(Math.max(rms, 1e-12));
}

/** Compute speech regions from mono PCM (48 kHz or any rate; times are in seconds). */
export function computeEnergyRegions(
  samples: Float32Array,
  sampleRate: number,
  options: EnergyRegionOptions = {},
): EnergyRegion[] {
  const windowMs = options.windowMs ?? 20;
  const hopMs = options.hopMs ?? 10;
  const thresholdDb = options.thresholdDb ?? -35;
  const minGapSec = options.minGapSec ?? 0.08;
  const minDurationSec = options.minDurationSec ?? 0.06;

  const win = Math.max(1, Math.round((windowMs / 1000) * sampleRate));
  const hop = Math.max(1, Math.round((hopMs / 1000) * sampleRate));

  const frames: Array<{ t: number; db: number }> = [];
  for (let i = 0; i + win <= samples.length; i += hop) {
    const t = i / sampleRate;
    frames.push({ t, db: rmsDb(samples, i, i + win) });
  }

  const raw: EnergyRegion[] = [];
  let i = 0;
  while (i < frames.length) {
    if (frames[i]!.db < thresholdDb) {
      i++;
      continue;
    }
    const startT = frames[i]!.t;
    let peakDb = frames[i]!.db;
    let j = i;
    while (j < frames.length && frames[j]!.db >= thresholdDb) {
      peakDb = Math.max(peakDb, frames[j]!.db);
      j++;
    }
    const endT = frames[j - 1]!.t + windowMs / 1000;
    raw.push({ startSec: startT, endSec: endT, peakDb });
    i = j;
  }

  if (raw.length === 0) return [];

  const merged: EnergyRegion[] = [raw[0]!];
  for (let k = 1; k < raw.length; k++) {
    const prev = merged[merged.length - 1]!;
    const cur = raw[k]!;
    if (cur.startSec - prev.endSec < minGapSec) {
      prev.endSec = cur.endSec;
      prev.peakDb = Math.max(prev.peakDb, cur.peakDb);
    } else {
      merged.push({ ...cur });
    }
  }

  return merged.filter((r) => r.endSec - r.startSec >= minDurationSec);
}

function percentileDb(frames: Array<{ db: number }>, p: number): number {
  if (frames.length === 0) return -60;
  const sorted = frames.map((f) => f.db).sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(p * sorted.length)),
  );
  return sorted[idx]!;
}

/**
 * Energy regions with noise floor from 10th percentile frame RMS (reference §6 spirit).
 */
export function computeEnergyRegionsAdaptive(
  samples: Float32Array,
  sampleRate: number,
  options: EnergyRegionOptions & { speechMarginDb?: number } = {},
): EnergyRegion[] {
  const windowMs = options.windowMs ?? 20;
  const hopMs = options.hopMs ?? 10;
  const win = Math.max(1, Math.round((windowMs / 1000) * sampleRate));
  const hop = Math.max(1, Math.round((hopMs / 1000) * sampleRate));
  const frames: Array<{ t: number; db: number }> = [];
  for (let i = 0; i + win <= samples.length; i += hop) {
    frames.push({ t: i / sampleRate, db: rmsDb(samples, i, i + win) });
  }
  const margin = options.speechMarginDb ?? 12;
  const floor = percentileDb(frames, 0.1);
  const thresholdDb = options.thresholdDb ?? floor + margin;
  return computeEnergyRegions(samples, sampleRate, {
    ...options,
    thresholdDb,
  });
}

/** Map whisper word starts (seconds) to the region they fall inside. */
export function wordsInRegions(
  regions: EnergyRegion[],
  words: Array<{ text: string; start: number; end: number }>,
): Array<{ regionIndex: number; words: typeof words }> {
  return regions.map((region, regionIndex) => ({
    regionIndex,
    words: words.filter(
      (w) => w.start >= region.startSec && w.start < region.endSec,
    ),
  }));
}