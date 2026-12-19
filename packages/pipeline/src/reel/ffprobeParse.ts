/**
 * Parse ffprobe JSON (-show_streams -show_format) into house ingest fields.
 */

import type { MediaProbeResult } from "./mediaIngest.js";

function parseFps(rate: unknown): number | undefined {
  if (typeof rate !== "string" && typeof rate !== "number") return undefined;
  const raw = String(rate);
  const [n, d] = raw.split("/").map(Number);
  if (!n || !d) return undefined;
  return n / d;
}

/** Display matrix / tag rotation in degrees (ffmpeg convention). */
export function rotationDegreesFromStream(stream: Record<string, unknown>): number | undefined {
  const tags = (stream.tags as Record<string, unknown> | undefined) ?? {};
  if (tags.rotate != null) {
    const deg = Number(tags.rotate);
    if (Number.isFinite(deg)) return normalizeRotation(deg);
  }
  const side = stream.side_data_list;
  if (Array.isArray(side)) {
    for (const row of side) {
      if (!row || typeof row !== "object") continue;
      const rot = (row as Record<string, unknown>).rotation;
      if (typeof rot === "number" && Number.isFinite(rot)) {
        return normalizeRotation(rot);
      }
    }
  }
  const direct = stream.rotation;
  if (typeof direct === "number" && Number.isFinite(direct)) {
    return normalizeRotation(direct);
  }
  return undefined;
}

export function normalizeRotation(deg: number): number {
  const n = ((deg % 360) + 360) % 360;
  if (n === 0) return 0;
  if (n === 90) return 90;
  if (n === 180) return 180;
  if (n === 270) return -90;
  return deg;
}

export function parseFfprobeJson(
  path: string,
  ffprobeJson: Record<string, unknown>,
): MediaProbeResult {
  const streams = (ffprobeJson.streams as Array<Record<string, unknown>>) ?? [];
  const fmt = (ffprobeJson.format as Record<string, unknown>) ?? {};
  const video = streams.find((s) => s.codec_type === "video");
  const audioStreams = streams.filter((s) => s.codec_type === "audio");
  const audio = audioStreams[0];

  const rotation = video ? rotationDegreesFromStream(video) : undefined;

  const slimFfprobe = {
    format: {
      duration: fmt.duration,
      format_name: fmt.format_name,
      size: fmt.size,
      bit_rate: fmt.bit_rate,
    },
    streams: streams.map((s) => ({
      index: s.index,
      codec_type: s.codec_type,
      codec_name: s.codec_name,
      width: s.width,
      height: s.height,
      r_frame_rate: s.r_frame_rate,
      avg_frame_rate: s.avg_frame_rate,
      sample_rate: s.sample_rate,
      channels: s.channels,
      rotation: s.rotation,
      tags: s.tags,
      side_data_list: s.side_data_list,
    })),
  };

  return {
    path,
    codec: String(video?.codec_name ?? audio?.codec_name ?? "unknown"),
    width: video?.width as number | undefined,
    height: video?.height as number | undefined,
    rotation,
    fps: video?.r_frame_rate
      ? parseFps(video.r_frame_rate)
      : video?.avg_frame_rate
        ? parseFps(video.avg_frame_rate)
        : undefined,
    durationSec: fmt.duration ? Number(fmt.duration) : undefined,
    audioSampleRate: audio?.sample_rate ? Number(audio.sample_rate) : undefined,
    audioChannels: audio?.channels as number | undefined,
    audioStreamCount: audioStreams.length,
    probeSource: "ffprobe",
    ffprobe: slimFfprobe,
  };
}