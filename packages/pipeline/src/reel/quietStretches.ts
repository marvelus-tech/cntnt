/**
 * Per-take quiet stretch detection (reference §6 gaps / stage1 asendcmd windows).
 * 20 ms RMS, noise floor percentile — avoids profiling speech as noise on arbitrary clips.
 */

import { computeEnergyRegionsAdaptive } from "./energyRegions.js";

export interface QuietStretchOptions {
  windowMs?: number;
  hopMs?: number;
  /** Minimum continuous quiet seconds to keep. */
  minDurationSec?: number;
  /** Merge quiet gaps shorter than this. */
  mergeGapSec?: number;
  /** Cap returned windows (longest first). */
  maxStretches?: number;
}

function rmsLinear(samples: Float32Array, start: number, end: number): number {
  let sum = 0;
  const n = end - start;
  if (n <= 0) return 0;
  for (let i = start; i < end; i++) {
    const v = samples[i] ?? 0;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

/** Quiet regions between adaptive speech regions (room tone / head silence). */
export function detectQuietStretches(
  samples: Float32Array,
  sampleRate: number,
  options: QuietStretchOptions = {},
): Array<[number, number]> {
  const windowMs = options.windowMs ?? 20;
  const hopMs = options.hopMs ?? 10;
  const minDurationSec = options.minDurationSec ?? 0.15;
  const mergeGapSec = options.mergeGapSec ?? 0.08;
  const maxStretches = options.maxStretches ?? 6;

  const speech = computeEnergyRegionsAdaptive(samples, sampleRate);
  const durationSec = samples.length / sampleRate;
  if (durationSec < minDurationSec) return [];

  const gaps: Array<{ startSec: number; endSec: number }> = [];
  let cursor = 0;
  for (const region of speech) {
    if (region.startSec - cursor >= minDurationSec) {
      gaps.push({ startSec: cursor, endSec: region.startSec });
    }
    cursor = Math.max(cursor, region.endSec);
  }
  if (durationSec - cursor >= minDurationSec) {
    gaps.push({ startSec: cursor, endSec: durationSec });
  }

  const win = Math.max(1, Math.round((windowMs / 1000) * sampleRate));
  const hop = Math.max(1, Math.round((hopMs / 1000) * sampleRate));
  const frameRms: number[] = [];
  for (let i = 0; i + win <= samples.length; i += hop) {
    frameRms.push(rmsLinear(samples, i, i + win));
  }
  const sorted = [...frameRms].sort((a, b) => a - b);
  const floor =
    sorted.length > 0
      ? sorted[Math.floor(sorted.length * 0.1)] ?? sorted[0]!
      : 0;
  const ceiling = floor * 10 ** (9 / 20);

  const refined: Array<[number, number]> = [];
  for (const gap of gaps) {
    const startIdx = Math.floor((gap.startSec * sampleRate) / hop);
    const endIdx = Math.min(
      frameRms.length,
      Math.ceil((gap.endSec * sampleRate) / hop),
    );
    let runStart: number | undefined;
    for (let fi = startIdx; fi < endIdx; fi++) {
      const quiet = (frameRms[fi] ?? 0) <= ceiling;
      const t = (fi * hop) / sampleRate;
      if (quiet && runStart == null) runStart = t;
      if (!quiet && runStart != null) {
        const end = t;
        if (end - runStart >= minDurationSec) {
          refined.push([round2(runStart), round2(end)]);
        }
        runStart = undefined;
      }
    }
    if (runStart != null) {
      const end = gap.endSec;
      if (end - runStart >= minDurationSec) {
        refined.push([round2(runStart), round2(end)]);
      }
    }
  }

  const merged = mergeWindows(refined, mergeGapSec, minDurationSec);
  merged.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  return merged.slice(0, maxStretches);
}

function mergeWindows(
  windows: Array<[number, number]>,
  mergeGapSec: number,
  minDurationSec: number,
): Array<[number, number]> {
  if (windows.length === 0) return [];
  const sorted = [...windows].sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [sorted[0]!];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const prev = out[out.length - 1]!;
    if (cur[0] - prev[1] <= mergeGapSec) {
      out[out.length - 1] = [prev[0], Math.max(prev[1], cur[1])];
    } else {
      out.push(cur);
    }
  }
  return out.filter(([s, e]) => e - s >= minDurationSec);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Primary afftdn noise-profile window for stage 1 (longest early stretch). */
export function pickStage1NoiseProfileWindow(
  stretches: Array<[number, number]>,
  variant: "main" | "outro",
): [number, number] | undefined {
  if (stretches.length === 0) return undefined;
  const minLen = variant === "outro" ? 0.2 : 0.25;
  const candidates = stretches.filter(([s, e]) => e - s >= minLen);
  const pool = candidates.length ? candidates : stretches;
  const early = pool.filter(([s]) => s < (variant === "outro" ? 8 : 30));
  const pickFrom = early.length ? early : pool;
  pickFrom.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  return pickFrom[0];
}