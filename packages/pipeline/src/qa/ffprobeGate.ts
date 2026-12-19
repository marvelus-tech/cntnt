import type {
  FfprobeFormat,
  FfprobeStreamSummary,
  VideoSpecGateOptions,
} from "./types.js";
import { REFERENCE_REEL_VIDEO } from "./types.js";

function parseFrameRate(rate?: string): number | undefined {
  if (!rate) return undefined;
  const [num, den] = rate.split("/").map((x) => Number(x));
  if (!num || !den) return Number(rate) || undefined;
  return num / den;
}

export function videoStreamFromProbe(
  probe: FfprobeFormat,
): FfprobeStreamSummary | undefined {
  return probe.streams?.find((s) => s.codec_type === "video");
}

export function audioStreamFromProbe(
  probe: FfprobeFormat,
): FfprobeStreamSummary | undefined {
  return probe.streams?.find((s) => s.codec_type === "audio");
}

export function evaluateVideoSpecGate(
  probe: FfprobeFormat,
  spec: VideoSpecGateOptions = REFERENCE_REEL_VIDEO,
): { pass: boolean; failures: string[] } {
  const failures: string[] = [];
  const video = videoStreamFromProbe(probe);
  const audio = audioStreamFromProbe(probe);

  if (!video) {
    failures.push("ffprobe: missing video stream");
  } else {
    if (spec.width && video.width !== spec.width) {
      failures.push(`ffprobe: width ${video.width} expected ${spec.width}`);
    }
    if (spec.height && video.height !== spec.height) {
      failures.push(`ffprobe: height ${video.height} expected ${spec.height}`);
    }
    if (spec.videoCodec && video.codec_name !== spec.videoCodec) {
      failures.push(
        `ffprobe: video codec ${video.codec_name} expected ${spec.videoCodec}`,
      );
    }
    if (spec.pixFmt && video.pix_fmt !== spec.pixFmt) {
      failures.push(`ffprobe: pix_fmt ${video.pix_fmt} expected ${spec.pixFmt}`);
    }
    if (spec.profileIncludes && video.profile) {
      const prof = video.profile.toLowerCase();
      if (!prof.includes(spec.profileIncludes.toLowerCase())) {
        failures.push(
          `ffprobe: profile ${video.profile} expected ${spec.profileIncludes}`,
        );
      }
    }
    if (spec.fps) {
      const fps = parseFrameRate(video.r_frame_rate);
      if (fps === undefined || Math.abs(fps - spec.fps) > 0.05) {
        failures.push(
          `ffprobe: fps ${fps ?? "?"} expected ${spec.fps}`,
        );
      }
    }
  }

  if (spec.audioCodec || spec.audioSampleRate) {
    if (!audio) {
      failures.push("ffprobe: missing audio stream");
    } else {
      if (spec.audioCodec && audio.codec_name !== spec.audioCodec) {
        failures.push(
          `ffprobe: audio codec ${audio.codec_name} expected ${spec.audioCodec}`,
        );
      }
      if (spec.audioSampleRate) {
        const sr = Number(audio.sample_rate);
        if (!Number.isFinite(sr) || sr !== spec.audioSampleRate) {
          failures.push(
            `ffprobe: sample_rate ${audio.sample_rate} expected ${spec.audioSampleRate}`,
          );
        }
      }
    }
  }

  return { pass: failures.length === 0, failures };
}