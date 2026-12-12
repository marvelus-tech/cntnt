import type { HouseRenderSection } from "./houseReel.js";

/** Deliverable tiers from reference §12 exports. */
export const HOUSE_EXPORT_TIERS = ["master", "chat", "small"] as const;
export type HouseExportTier = (typeof HOUSE_EXPORT_TIERS)[number];

/** Worker/ffmpeg segment names (reference uses hook + rest + end). */
export const HOUSE_WORKER_SECTIONS = ["hook", "rest", "end"] as const;
export type HouseWorkerSection = (typeof HOUSE_WORKER_SECTIONS)[number];

export interface HouseExportEncode {
  tier: HouseExportTier;
  label: string;
  description: string;
  video: {
    codec: "libx264";
    preset: "medium" | "slow";
    crf?: number;
    maxrate?: string;
    bufsize?: string;
    bitrate?: string;
    profile: "high";
    pixFmt: "yuv420p";
  };
  audio: {
    codec: "aac";
    bitrate: string;
    channels: 2;
    copyFromMaster?: boolean;
  };
  segmentNote: string;
}

const MASTER_ENCODE: HouseExportEncode = {
  tier: "master",
  label: "Master",
  description: "Full quality for archive and re-edits (CRF 15 segments, AAC 256k).",
  video: {
    codec: "libx264",
    preset: "medium",
    crf: 15,
    profile: "high",
    pixFmt: "yuv420p",
  },
  audio: {
    codec: "aac",
    bitrate: "256k",
    channels: 2,
  },
  segmentNote:
    "Render hook, rest body chunks, and end card segments then concat with stream copy.",
};

const CHAT_ENCODE: HouseExportEncode = {
  tier: "chat",
  label: "Chat copy",
  description: "Instagram-friendly size (CRF 23, maxrate 9M, audio copy from master).",
  video: {
    codec: "libx264",
    preset: "slow",
    crf: 23,
    maxrate: "9M",
    bufsize: "18M",
    profile: "high",
    pixFmt: "yuv420p",
  },
  audio: {
    codec: "aac",
    bitrate: "256k",
    channels: 2,
    copyFromMaster: true,
  },
  segmentNote: "Transcode master deliverable with capped video bitrate for chat apps.",
};

const SMALL_ENCODE: HouseExportEncode = {
  tier: "small",
  label: "Small copy",
  description: "Lightweight share file (2200k video, AAC 128k).",
  video: {
    codec: "libx264",
    preset: "medium",
    bitrate: "2200k",
    maxrate: "2200k",
    bufsize: "4400k",
    profile: "high",
    pixFmt: "yuv420p",
  },
  audio: {
    codec: "aac",
    bitrate: "128k",
    channels: 2,
  },
  segmentNote: "Single pass capped bitrate export for DMs and previews.",
};

export function resolveHouseExportEncode(
  tier: HouseExportTier = "master",
): HouseExportEncode {
  switch (tier) {
    case "chat":
      return CHAT_ENCODE;
    case "small":
      return SMALL_ENCODE;
    default:
      return MASTER_ENCODE;
  }
}

/** Map Studio section ids to worker section keys (body → rest). */
export function houseWorkerSectionKey(
  section: HouseRenderSection,
): HouseWorkerSection {
  if (section === "body") return "rest";
  return section;
}

export function houseStudioSectionFromWorker(
  section: HouseWorkerSection | HouseRenderSection,
): HouseRenderSection {
  if (section === "rest") return "body";
  return section as HouseRenderSection;
}

export function houseWorkerSectionKeys(
  sections: HouseRenderSection[] = ["hook", "body", "end"],
): HouseWorkerSection[] {
  return sections.map((s) => houseWorkerSectionKey(s));
}