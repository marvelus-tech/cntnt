/**
 * Keep in sync with `api/_lib/credits.ts`.
 */
export const MIN_CREDITS_PER_GENERATE = 5;
export const CREDIT_MENU = {
  studio_generate: 12,
  render: 35,
  bundle: 40,
} as const;

/** Balance needed for a typical Studio generate (caption + recipe). */
export const CREDITS_PER_STUDIO_GENERATE = CREDIT_MENU.studio_generate;

/** Reel MP4 export up to about 12s (matches `MEDIA_RENDER_CREDITS` on the API). */
export const MEDIA_RENDER_CREDITS = CREDIT_MENU.render;

export const BILLING_SETTINGS_PATH = "/settings/billing";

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

export function creditBalanceState(balance: number): CreditBalanceState {
  if (balance <= 0) return "empty";
  if (balance < CREDITS_PER_STUDIO_GENERATE) return "low";
  return "ok";
}