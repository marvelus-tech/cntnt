import type { ContactSheet, DraftPreview, HouseReelProject } from "@cntnt/edit-recipe";
import { outputTimelineDurationSec } from "./buildCaptionPlan.js";

export interface DraftPreviewRecipeMeta {
  width: number;
  height: number;
  fps: number;
  durationSec?: number;
}

export function buildDraftPreview(
  project: Pick<HouseReelProject, "phrases" | "draftPreview">,
  recipe: DraftPreviewRecipeMeta,
  contactSheet: ContactSheet,
): DraftPreview {
  const durationSec =
    recipe.durationSec ??
    Math.max(
      outputTimelineDurationSec(project.phrases),
      contactSheet.tiles[contactSheet.tiles.length - 1]?.timeSec ?? 0,
    );

  const sampleTimesSec = contactSheet.tiles.map((t) => t.timeSec);
  const priorUrl = project.draftPreview?.previewMp4Url;

  const base: DraftPreview = {
    engine: "remotion",
    status: "ready",
    width: recipe.width,
    height: recipe.height,
    fps: recipe.fps,
    durationSec,
    modalJob: {
      preset: "house_draft_v1",
      width: recipe.width,
      height: recipe.height,
      fps: recipe.fps,
      crf: 28,
      sampleTimesSec,
    },
  };

  if (priorUrl) {
    return { ...base, previewMp4Url: priorUrl };
  }
  return base;
}