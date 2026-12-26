import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  mainVoiceProbeDurationSec,
  resolveHouseRecipeDurationSec,
} from "@cntnt/pipeline";

/**
 * Keep pricing bands in sync with `api/_lib/reels.ts` and `api/_lib/credits.ts`.
 */
export const MIN_CREDITS_PER_GENERATE = 5;
export const CREDIT_MENU = {
  studio_generate: 12,
  render: 35,
  bundle: 40,
} as const;

/** Legacy credits per single short-band reel (≤30s). */
export const LEGACY_CREDITS_PER_REEL = CREDIT_MENU.render;
export const MEDIA_RENDER_CREDITS = LEGACY_CREDITS_PER_REEL;

export const EXPORT_MAX_SECONDS = 60;
export const FREE_WATERMARK_MAX_SECONDS = 30;
export const REEL_BAND_SHORT_MAX_SECONDS = 30;

/** Balance needed for a typical Studio generate (caption + recipe). */
export const CREDITS_PER_STUDIO_GENERATE = CREDIT_MENU.studio_generate;

export const BILLING_SETTINGS_PATH = "/settings/billing";

export function walletReelsFromCredits(creditBalance: number): number {
  if (creditBalance <= 0) return 0;
  return Math.floor(creditBalance / LEGACY_CREDITS_PER_REEL);
}

export function reelsRequiredForDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 1;
  if (durationSec > EXPORT_MAX_SECONDS) return 2;
  if (durationSec <= REEL_BAND_SHORT_MAX_SECONDS) return 1;
  return 2;
}

export function exportDurationSecondsFromRecipe(
  recipeOrDurationSec?: EditRecipe | number,
): number {
  if (typeof recipeOrDurationSec === "number") {
    if (recipeOrDurationSec > 0) return recipeOrDurationSec;
    return EXPORT_MAX_SECONDS;
  }
  const recipe = recipeOrDurationSec;
  const house = recipe?.houseProject;
  if (house?.phrases?.length) {
    return resolveHouseRecipeDurationSec(
      house.phrases,
      mainVoiceProbeDurationSec(house),
      EXPORT_MAX_SECONDS,
    );
  }
  if (typeof recipe?.durationSec === "number" && recipe.durationSec > 0) {
    return recipe.durationSec;
  }
  const preview = house?.draftPreview?.durationSec;
  if (typeof preview === "number" && preview > 0) return preview;
  return EXPORT_MAX_SECONDS;
}

export type ExportButtonCostLabel =
  | { kind: "free_trial" }
  | { kind: "reels"; reels: number }
  | { kind: "repeat" };

export function exportButtonCostLabel(params: {
  durationSec?: number;
  freeWatermarkedTrialAvailable: boolean;
  isRepeatInput?: boolean;
}): ExportButtonCostLabel {
  if (params.isRepeatInput) return { kind: "repeat" };
  const duration = exportDurationSecondsFromRecipe(params.durationSec);
  const reels = reelsRequiredForDuration(duration);
  if (
    params.freeWatermarkedTrialAvailable &&
    duration <= FREE_WATERMARK_MAX_SECONDS
  ) {
    return { kind: "free_trial" };
  }
  return { kind: "reels", reels };
}

export function formatExportMp4ButtonLabel(cost: ExportButtonCostLabel): string {
  if (cost.kind === "free_trial") return "Export MP4 · Free trial";
  if (cost.kind === "repeat") return "Export MP4 · No extra reel";
  if (cost.reels === 1) return "Export MP4 · 1 reel";
  return "Export MP4 · 2 reels";
}

export function reelShortfallMessage(
  balanceReels: number,
  requiredReels: number,
): string {
  const bal = balanceReels.toLocaleString("en-AU");
  const req = requiredReels.toLocaleString("en-AU");
  const unit = requiredReels === 1 ? "reel" : "reels";
  return `You have ${bal} ${balanceReels === 1 ? "reel" : "reels"}; this export needs ${req} ${unit}.`;
}

/** @deprecated Use reelShortfallMessage */
export function creditShortfallMessage(
  balance: number,
  required: number,
): string {
  return `You have ${balance.toLocaleString("en-AU")} credits; this export needs ${required.toLocaleString("en-AU")}.`;
}

export function exportCreditCostLabel(credits: number = MEDIA_RENDER_CREDITS): string {
  return `${credits.toLocaleString("en-AU")} credits`;
}

export type CreditBalanceState = "ok" | "low" | "empty";

export function creditBalanceState(balanceReels: number): CreditBalanceState {
  if (balanceReels <= 0) return "empty";
  if (balanceReels < 1) return "low";
  return "ok";
}

export function reelBalanceState(balanceReels: number): CreditBalanceState {
  return creditBalanceState(balanceReels);
}