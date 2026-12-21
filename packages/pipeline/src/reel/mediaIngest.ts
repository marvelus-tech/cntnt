/**
 * Video/audio ingest probes (reference §5). Prefer ffprobe JSON from a worker;
 * path heuristics remain a test / last-resort fallback only.
 */

import { parseFfprobeJson } from "./ffprobeParse.js";

export interface MediaProbeResult {
  path: string;
  codec: string;
  width?: number;
  height?: number;
  rotation?: number;
  fps?: number;
  durationSec?: number;
  audioSampleRate?: number;
  audioChannels?: number;
  audioStreamCount?: number;
  probeSource?: "ffprobe" | "infer";
  /** Trimmed ffprobe payload persisted on manifests when probeSource=ffprobe. */
  ffprobe?: Record<string, unknown>;
}

export interface MediaIngestPlan {
  probe: MediaProbeResult;
  /** Target mono 48 kHz WAV path (worker writes here). */
  audioExtractTarget: string;
  extractCommand: string;
}

const VIDEO_EXT = /\.(mov|mp4|m4v|webm|mkv)$/i;
const AUDIO_EXT = /\.(m4a|wav|mp3|aac)$/i;

export function inferProbeFromPath(path: string): MediaProbeResult {
  const lower = path.toLowerCase();
  if (VIDEO_EXT.test(lower)) {
    return {
      path,
      codec: lower.endsWith(".mov") ? "hevc" : "h264",
      width: 1920,
      height: 1080,
      rotation: -90,
      fps: 30,
      durationSec: 30,
      audioSampleRate: 48_000,
      audioChannels: 1,
      probeSource: "infer",
    };
  }
  if (AUDIO_EXT.test(lower)) {
    return {
      path,
      codec: "aac",
      durationSec: 60,
      audioSampleRate: 48_000,
      audioChannels: 1,
      probeSource: "infer",
    };
  }
  return { path, codec: "unknown", probeSource: "infer" };
}

/**
 * Probe media metadata. Pass `ffprobeJson` when a worker has already run ffprobe.
 */
export function probeMediaMetadata(
  path: string,
  ffprobeJson?: Record<string, unknown>,
): MediaProbeResult {
  if (ffprobeJson) return parseFfprobeJson(path, ffprobeJson);
  return inferProbeFromPath(path);
}

export interface PlanAudioExtractOptions {
  /** Optional stage-1 filter graph (reference §8.1) applied after decode. */
  audioFilter?: string;
}

/** Build ffmpeg extract-to-48k-mono plan (worker executes). */
export function planAudioExtract(
  inputPath: string,
  outputWavPath: string,
  options: PlanAudioExtractOptions = {},
): MediaIngestPlan {
  const probe = probeMediaMetadata(inputPath);
  const filterPart = options.audioFilter
    ? ` -af ${JSON.stringify(options.audioFilter)}`
    : "";
  const extractCommand = [
    "ffmpeg -y -i",
    JSON.stringify(inputPath),
    `${filterPart} -ac 1 -ar 48000 -c:a pcm_f32le -sample_fmt flt`,
    JSON.stringify(outputWavPath),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    probe,
    audioExtractTarget: outputWavPath,
    extractCommand,
  };
}