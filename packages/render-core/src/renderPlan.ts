import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  HOUSE_VISUAL_PRESET,
  houseFfmpegEqFilter,
  resolveHouseSectionRanges,
  SOSHL_HOUSE_BROLL_GRADE,
  SOSHL_HOUSE_HOOK_GRADE,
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
  output: {
    codec: "libx264";
    pixelFormat: "yuv420p";
    crf: number;
    preset: "medium";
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

export function buildRenderPlan(jobId: string, recipe: EditRecipe): RenderPlan {
  const isHouse = isHouseRender(recipe);
  const brollGrade = recipe.visual?.grade ?? SOSHL_HOUSE_BROLL_GRADE;
  const hookGrade = recipe.houseProject?.hook?.grade ?? SOSHL_HOUSE_HOOK_GRADE;
  const sectionRanges =
    isHouse && recipe.houseProject
      ? resolveHouseSectionRanges(recipe.houseProject, recipe.durationSec)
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
    videoGradeFilter: isHouse ? houseFfmpegEqFilter(brollGrade) : undefined,
    hookGradeFilter: isHouse ? houseFfmpegEqFilter(hookGrade) : undefined,
    renderSections: recipe.renderSections,
    sectionRanges,
    partialRenderNote:
      recipe.renderSections && recipe.renderSections.length > 0
        ? PARTIAL_RENDER_NOTE
        : undefined,
    output: {
      codec: "libx264",
      pixelFormat: "yuv420p",
      crf: 18,
      preset: "medium",
    },
  };
}