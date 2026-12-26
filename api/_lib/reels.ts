import { createHash } from "node:crypto";
import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  mainVoiceProbeDurationSec,
  resolveHouseRecipeDurationSec,
} from "@cntnt/pipeline";

/** Legacy wallet credits per one reel export band (≤30s). */
export const LEGACY_CREDITS_PER_REEL = 35;

export const EXPORT_MAX_SECONDS = 60;
export const FREE_WATERMARK_MAX_SECONDS = 30;
export const REEL_BAND_SHORT_MAX_SECONDS = 30;

export const REELS_ONE_BAND = 1;
export const REELS_TWO_BAND = 2;

/** @deprecated Use reel bands; kept for studio token menu until PR2. */
export const MEDIA_RENDER_CREDITS = LEGACY_CREDITS_PER_REEL;

export function walletReelsFromCredits(creditBalance: number): number {
  if (creditBalance <= 0) return 0;
  return Math.floor(creditBalance / LEGACY_CREDITS_PER_REEL);
}

export function creditsForReels(reels: number): number {
  const n = Math.max(1, Math.floor(reels));
  return n * LEGACY_CREDITS_PER_REEL;
}

export function exportDurationSeconds(recipe: EditRecipe): number {
  const house = recipe.houseProject;
  if (house?.phrases?.length) {
    return resolveHouseRecipeDurationSec(
      house.phrases,
      mainVoiceProbeDurationSec(house),
      EXPORT_MAX_SECONDS,
    );
  }
  if (typeof recipe.durationSec === "number" && recipe.durationSec > 0) {
    return recipe.durationSec;
  }
  const preview = house?.draftPreview?.durationSec;
  if (typeof preview === "number" && preview > 0) return preview;
  return EXPORT_MAX_SECONDS;
}

export function reelsRequiredForDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return REELS_ONE_BAND;
  }
  if (durationSec > EXPORT_MAX_SECONDS) {
    throw new RangeError(
      `Reel length ${durationSec.toFixed(1)}s exceeds ${EXPORT_MAX_SECONDS}s export cap`,
    );
  }
  if (durationSec <= REEL_BAND_SHORT_MAX_SECONDS) return REELS_ONE_BAND;
  return REELS_TWO_BAND;
}

export function reelsRequiredForRecipe(recipe: EditRecipe): number {
  return reelsRequiredForDuration(exportDurationSeconds(recipe));
}

export function freeWatermarkedTrialEligible(
  recipe: EditRecipe,
  renderSections?: string[],
): boolean {
  if (renderSections?.length) return false;
  const duration = exportDurationSeconds(recipe);
  return duration <= FREE_WATERMARK_MAX_SECONDS;
}

export function mediaRenderInputHash(
  recipe: EditRecipe,
  renderSections?: string[],
): string {
  const payload = {
    durationSec: exportDurationSeconds(recipe),
    houseExportTier:
      recipe.houseExportTier ??
      recipe.houseProject?.exportProfile?.tier ??
      "master",
    houseProject: recipe.houseProject,
    houseSourceUrls: recipe.houseSourceUrls ?? null,
    renderSections:
      renderSections?.length ? [...renderSections].sort() : null,
    visual: recipe.visual ?? null,
    videoSource: recipe.videoSource ?? null,
  };
  const canonical = JSON.stringify(payload);
  return createHash("sha256").update(canonical).digest("hex").slice(0, 40);
}

export function mediaRenderInputIdempotencyKey(inputHash: string): string {
  return `spend:media-render:input:${inputHash}`;
}