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

export type CreditBalanceState = "ok" | "low" | "empty";

export function creditBalanceState(balance: number): CreditBalanceState {
  if (balance <= 0) return "empty";
  if (balance < CREDITS_PER_STUDIO_GENERATE) return "low";
  return "ok";
}