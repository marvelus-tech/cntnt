import { creditShortfallMessage } from "../creditsConfig";
import { InsufficientCreditsError } from "./insufficientCredits";

export type InsufficientCreditsPayload = {
  error?: string;
  code?: string;
  balance?: number;
  required?: number;
  buyUrl?: string;
};

export function insufficientCreditsFromPayload(
  data: InsufficientCreditsPayload,
  fallbackRequired: number,
): InsufficientCreditsError | null {
  if (data.code !== "insufficient_credits") return null;
  const balance = typeof data.balance === "number" ? data.balance : 0;
  const required =
    typeof data.required === "number" ? data.required : fallbackRequired;
  const apiMessage = creditShortfallMessage(balance, required);
  return new InsufficientCreditsError(
    balance,
    required,
    data.buyUrl,
    apiMessage,
  );
}

export function insufficientCreditsFromResponse(
  status: number,
  data: unknown,
  fallbackRequired: number,
): InsufficientCreditsError | null {
  if (status !== 402 || !data || typeof data !== "object") return null;
  return insufficientCreditsFromPayload(
    data as InsufficientCreditsPayload,
    fallbackRequired,
  );
}