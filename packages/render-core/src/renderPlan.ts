import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  HOUSE_VISUAL_PRESET,
  colorGradeFfmpegFilter,
  houseFfmpegEqFilter,
  houseWorkerSectionKeys,
  resolveHouseExportEncode,
  resolveHouseSectionRanges,
  SOSHL_HOUSE_BROLL_GRADE,
  SOSHL_HOUSE_HOOK_GRADE,
  type HouseExportEncode,
  type HouseExportTier,
  type HouseSectionRange,
} from "@cntnt/edit-recipe";
import { getAudioFilterGraph } from "./audio.js";
import { listMaskKeyframeTimes } from "./mask.js";

export interface RenderPlan {
  jobId: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  durationInFrames: number;
  audioFilter: string;
  maskKeyframeTimes: number[];
  /** ffmpeg -vf fragment for B-roll when renderPreset is soshl-house */
  videoGradeFilter?: string;
  hookGradeFilter?: string;
  renderPreset: EditRecipe["renderPreset"];
  renderSections?: EditRecipe["renderSections"];
  sectionRanges?: HouseSectionRange[];
  partialRenderNote?: string;
  houseExportTier?: HouseExportTier;
  houseExportEncode?: HouseExportEncode;
  /** Worker segment keys: hook, rest (body), end. */
  workerSectionKeys?: ReturnType<typeof houseWorkerSectionKeys>;
  output: {
    codec: "libx264";
    pixelFormat: "yuv420p";
    crf: number;
    preset: "medium" | "slow";
  };
}

const PARTIAL_RENDER_NOTE =
  "Partial sections: render hook/body/end MP4 segments from houseProject EDL ranges, concat with -f concat -safe 0 -c copy, remux master voice audio (-map 0:v -map 1:a -shortest). When a prior output URL exists, unchanged sections are sliced from that MP4 before concat.";

function isHouseRender(recipe: EditRecipe): boolean {
  return (
    recipe.renderPreset === "soshl-house" ||
    recipe.visual?.preset === HOUSE_VISUAL_PRESET
  );
}

function resolveExportTier(recipe: EditRecipe): HouseExportTier {
  return (
    recipe.houseExportTier ??
    recipe.houseProject?.exportProfile?.tier ??
    "master"
  );
}

export function buildRenderPlan(jobId: string, recipe: EditRecipe): RenderPlan {
  const isHouse = isHouseRender(recipe);
  const brollGrade = recipe.visual?.grade ?? SOSHL_HOUSE_BROLL_GRADE;
  const hookGrade = recipe.houseProject?.hook?.grade ?? SOSHL_HOUSE_HOOK_GRADE;
  // A chosen color grade replaces the legacy hook/body eq split.
  const namedGrade = recipe.visual?.colorGrade
    ? colorGradeFfmpegFilter(recipe.visual.colorGrade)
    : undefined;
  const sectionRanges =
    isHouse && recipe.houseProject
      ? resolveHouseSectionRanges(recipe.houseProject, recipe.durationSec)
      : undefined;
  const houseExportTier = isHouse ? resolveExportTier(recipe) : undefined;
  const houseExportEncode = houseExportTier
    ? resolveHouseExportEncode(houseExportTier)
    : undefined;
  const renderSections =
    recipe.renderSections && recipe.renderSections.length > 0
      ? recipe.renderSections
      : undefined;
  const workerSectionKeys =
    isHouse && sectionRanges
      ? houseWorkerSectionKeys(renderSections)
      : undefined;

  return {
    jobId,
    width: recipe.width,
    height: recipe.height,
    fps: recipe.fps,
    durationSec: recipe.durationSec,
    durationInFrames: Math.round(recipe.durationSec * recipe.fps),
    audioFilter: getAudioFilterGraph(recipe),
    maskKeyframeTimes: listMaskKeyframeTimes(recipe),
    renderPreset: recipe.renderPreset ?? "default",
    videoGradeFilter:
      namedGrade ?? (isHouse ? houseFfmpegEqFilter(brollGrade) : undefined),
    hookGradeFilter:
      namedGrade ?? (isHouse ? houseFfmpegEqFilter(hookGrade) : undefined),
    renderSections: recipe.renderSections,
    sectionRanges,
    partialRenderNote:
      recipe.renderSections && recipe.renderSections.length > 0
        ? PARTIAL_RENDER_NOTE
        : undefined,
    houseExportTier,
    houseExportEncode,
    workerSectionKeys,
    output: {
      codec: "libx264",
      pixelFormat: "yuv420p",
      crf: houseExportEncode?.video.crf ?? 18,
      preset: houseExportEncode?.video.preset ?? "medium",
    },
  };
}