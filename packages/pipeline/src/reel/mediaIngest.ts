/**
 * Video/audio ingest probes (reference §5). Production workers shell out to ffprobe;
 * this module defines the contract and a deterministic stub for tests.
 */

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
}

export interface MediaIngestPlan {
  probe: MediaProbeResult;
  /** Target mono 48 kHz WAV path (worker writes here). */
  audioExtractTarget: string;
  extractCommand: string;
}

const VIDEO_EXT = /\.(mov|mp4|m4v|webm|mkv)$/i;
const AUDIO_EXT = /\.(m4a|wav|mp3|aac)$/i;

function inferProbeFromPath(path: string): MediaProbeResult {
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
    };
  }
  if (AUDIO_EXT.test(lower)) {
    return {
      path,
      codec: "aac",
      durationSec: 60,
      audioSampleRate: 48_000,
      audioChannels: 1,
    };
  }
  return { path, codec: "unknown" };
}

/**
 * Probe media metadata. Pass `ffprobeJson` when a worker has already run ffprobe.
 */
export function probeMediaMetadata(
  path: string,
  ffprobeJson?: Record<string, unknown>,
): MediaProbeResult {
  if (ffprobeJson) {
    const streams = (ffprobeJson.streams as Array<Record<string, unknown>>) ?? [];
    const fmt = (ffprobeJson.format as Record<string, unknown>) ?? {};
    const video = streams.find((s) => s.codec_type === "video");
    const audio = streams.find((s) => s.codec_type === "audio");
    return {
      path,
      codec: String(video?.codec_name ?? audio?.codec_name ?? "unknown"),
      width: video?.width as number | undefined,
      height: video?.height as number | undefined,
      rotation: video?.rotation as number | undefined,
      fps: video?.r_frame_rate
        ? parseFps(String(video.r_frame_rate))
        : undefined,
      durationSec: fmt.duration ? Number(fmt.duration) : undefined,
      audioSampleRate: audio?.sample_rate
        ? Number(audio.sample_rate)
        : undefined,
      audioChannels: audio?.channels as number | undefined,
    };
  }
  return inferProbeFromPath(path);
}

function parseFps(rate: string): number | undefined {
  const [n, d] = rate.split("/").map(Number);
  if (!n || !d) return undefined;
  return n / d;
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
    `${filterPart} -ac 1 -ar 48000 -sample_fmt flt`,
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