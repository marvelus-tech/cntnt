/** Mirror of `api/_lib/billingCatalog.ts` for Studio UI (keep in sync). */
export const BILLING_SKU_REEL_PACK = "reel_pack" as const;
export const BILLING_SKU_CREATOR_PACK = "creator_pack" as const;
export const BILLING_SKU_CREATOR_MONTHLY = "creator_monthly" as const;
export const BILLING_SKU_CREATOR_TOPUP = "creator_topup" as const;

export type HybridBillingSku =
  | typeof BILLING_SKU_REEL_PACK
  | typeof BILLING_SKU_CREATOR_PACK
  | typeof BILLING_SKU_CREATOR_MONTHLY
  | typeof BILLING_SKU_CREATOR_TOPUP;

export interface BillingPackCard {
  sku: HybridBillingSku;
  name: string;
  priceUsdCents: number;
  priceLabel: string;
  reelsGranted: number;
  maxCleanExportSec: number;
  checkoutMode: "payment" | "subscription";
  requiresActiveCreatorMonthly: boolean;
  blurb: string;
  perReelUsd: number | null;
}

export interface BillingCatalogResponse {
  free: {
    priceUsdCents: number;
    reels: number;
    blurb: string;
  };
  packs: BillingPackCard[];
}

export const STATIC_BILLING_CATALOG: BillingCatalogResponse = {
  free: {
    priceUsdCents: 0,
    reels: 0,
    blurb:
      "1 watermarked export up to 30s and unlimited browser previews. No card required.",
  },
  packs: [
    {
      sku: BILLING_SKU_REEL_PACK,
      name: "Reel Pack",
      priceUsdCents: 500,
      priceLabel: "$5",
      reelsGranted: 5,
      maxCleanExportSec: 30,
      checkoutMode: "payment",
      requiresActiveCreatorMonthly: false,
      blurb: "5 clean reels up to 30s each ($1 per reel).",
      perReelUsd: 1,
    },
    {
      sku: BILLING_SKU_CREATOR_PACK,
      name: "Creator Pack",
      priceUsdCents: 1200,
      priceLabel: "$12",
      reelsGranted: 15,
      maxCleanExportSec: 60,
      checkoutMode: "payment",
      requiresActiveCreatorMonthly: false,
      blurb: "15 clean reels up to 60s each.",
      perReelUsd: 0.8,
    },
    {
      sku: BILLING_SKU_CREATOR_MONTHLY,
      name: "Creator Monthly",
      priceUsdCents: 1900,
      priceLabel: "$19/mo",
      reelsGranted: 25,
      maxCleanExportSec: 60,
      checkoutMode: "subscription",
      requiresActiveCreatorMonthly: false,
      blurb: "25 clean reels up to 60s each month, caption presets, free re-exports while active.",
      perReelUsd: 0.76,
    },
    {
      sku: BILLING_SKU_CREATOR_TOPUP,
      name: "Creator Top-Up",
      priceUsdCents: 600,
      priceLabel: "$6",
      reelsGranted: 10,
      maxCleanExportSec: 60,
      checkoutMode: "payment",
      requiresActiveCreatorMonthly: true,
      blurb: "10 extra reels for active Creator Monthly subscribers.",
      perReelUsd: 0.6,
    },
  ],
};