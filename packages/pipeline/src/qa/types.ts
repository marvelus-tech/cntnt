import type { QaGates } from "@cntnt/edit-recipe";

export interface FfprobeStreamSummary {
  codec_type?: string;
  codec_name?: string;
  profile?: string;
  width?: number;
  height?: number;
  pix_fmt?: string;
  r_frame_rate?: string;
  sample_rate?: string;
  channels?: number;
}

export interface FfprobeFormat {
  streams?: FfprobeStreamSummary[];
  format?: { duration?: string };
}

export interface LoudnessMeasurement {
  integratedLufs?: number;
  truePeakDbtp?: number;
  lra?: number;
}

export interface VideoSpecGateOptions {
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  pixFmt?: string;
  profileIncludes?: string;
  audioCodec?: string;
  audioSampleRate?: number;
}

export const REFERENCE_REEL_VIDEO: VideoSpecGateOptions = {
  width: 1080,
  height: 1920,
  fps: 30,
  videoCodec: "h264",
  pixFmt: "yuv420p",
  profileIncludes: "high",
  audioCodec: "aac",
  audioSampleRate: 48_000,
};

export const REFERENCE_MASTER_LOUDNESS = {
  integratedLufsTarget: -14,
  integratedLufsTolerance: 1.5,
  truePeakMaxDbtp: -1,
};

export type QaGateResult = QaGates;