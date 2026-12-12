import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  houseFfmpegEqFilter,
  SOSHL_HOUSE_BROLL_GRADE,
  SOSHL_HOUSE_HOOK_GRADE,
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
  partialRenderNote?: string;
  output: {
    codec: "libx264";
    pixelFormat: "yuv420p";
    crf: number;
    preset: "medium";
  };
}

const PARTIAL_RENDER_NOTE =
  "Partial sections: render hook/body/end MP4 segments separately, then concat demuxer -c copy and remux audio (reference docs/reel-house-reference.md §12). Phase-1 API accepts renderSections; worker may still full-render slate.";

export function buildRenderPlan(jobId: string, recipe: EditRecipe): RenderPlan {
  const isHouse = recipe.renderPreset === "soshl-house";
  const hookGrade = recipe.houseProject?.hook?.grade ?? SOSHL_HOUSE_HOOK_GRADE;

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
    videoGradeFilter: isHouse
      ? houseFfmpegEqFilter(SOSHL_HOUSE_BROLL_GRADE)
      : undefined,
    hookGradeFilter: isHouse ? houseFfmpegEqFilter(hookGrade) : undefined,
    renderSections: recipe.renderSections,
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