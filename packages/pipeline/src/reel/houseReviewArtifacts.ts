import type { HouseReelProject } from "@cntnt/edit-recipe";
import { buildContactSheet } from "./buildContactSheet.js";
import {
  buildDraftPreview,
  type DraftPreviewRecipeMeta,
} from "./buildDraftPreview.js";
import { outputTimelineDurationSec } from "./buildCaptionPlan.js";
import {
  mainVoiceProbeDurationSec,
  resolveHouseRecipeDurationSec,
} from "./houseExportDuration.js";

/** Attach contact sheet + draft preview spec to a house project for Studio. */
export function attachHouseReviewArtifacts(
  project: HouseReelProject,
  recipe: DraftPreviewRecipeMeta,
): HouseReelProject {
  const durationSec =
    project.phrases.length > 0
      ? resolveHouseRecipeDurationSec(
          project.phrases,
          mainVoiceProbeDurationSec(project),
        )
      : Math.max(
          recipe.durationSec ?? 0,
          outputTimelineDurationSec(project.phrases),
        );
  const contactSheet = buildContactSheet({ project, durationSec });
  const draftPreview = buildDraftPreview(project, {
    ...recipe,
    durationSec,
  }, contactSheet);
  const priorSheetUrl = project.contactSheet?.sheetImageUrl;
  if (priorSheetUrl) {
    contactSheet.sheetImageUrl = priorSheetUrl;
  }
  return {
    ...project,
    contactSheet,
    draftPreview,
  };
}