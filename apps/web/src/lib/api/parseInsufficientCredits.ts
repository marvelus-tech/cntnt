import { creditShortfallMessage, reelShortfallMessage } from "../creditsConfig";
import { InsufficientCreditsError } from "./insufficientCredits";

export type InsufficientCreditsPayload = {
  error?: string;
  code?: string;
  balance?: number;
  required?: number;
  balanceReels?: number;
  requiredReels?: number;
  buyUrl?: string;
};

export function insufficientCreditsFromPayload(
  data: InsufficientCreditsPayload,
  fallbackRequiredReels: number,
): InsufficientCreditsError | null {
  if (data.code === "insufficient_reels") {
    const balanceReels =
      typeof data.balanceReels === "number"
        ? data.balanceReels
        : typeof data.balance === "number"
          ? data.balance
          : 0;
    const requiredReels =
      typeof data.requiredReels === "number"
        ? data.requiredReels
        : typeof data.required === "number"
          ? data.required
          : fallbackRequiredReels;
    const apiMessage = reelShortfallMessage(balanceReels, requiredReels);
    return new InsufficientCreditsError(
      balanceReels,
      requiredReels,
      data.buyUrl,
      apiMessage,
    );
  }
  if (data.code !== "insufficient_credits") return null;
  const balance = typeof data.balance === "number" ? data.balance : 0;
  const required =
    typeof data.required === "number" ? data.required : fallbackRequiredReels;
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
  fallbackRequiredReels: number,
): InsufficientCreditsError | null {
  if (status !== 402 || !data || typeof data !== "object") return null;
  return insufficientCreditsFromPayload(
    data as InsufficientCreditsPayload,
    fallbackRequiredReels,
  );
}