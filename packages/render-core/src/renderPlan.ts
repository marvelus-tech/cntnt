import type { EditRecipe } from "@cntnt/edit-recipe";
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
  output: {
    codec: "libx264";
    pixelFormat: "yuv420p";
    crf: number;
    preset: "medium";
  };
}

export function buildRenderPlan(jobId: string, recipe: EditRecipe): RenderPlan {
  return {
    jobId,
    width: recipe.width,
    height: recipe.height,
    fps: recipe.fps,
    durationSec: recipe.durationSec,
    durationInFrames: Math.round(recipe.durationSec * recipe.fps),
    audioFilter: getAudioFilterGraph(recipe),
    maskKeyframeTimes: listMaskKeyframeTimes(recipe),
    output: {
      codec: "libx264",
      pixelFormat: "yuv420p",
      crf: 18,
      preset: "medium",
    },
  };
}