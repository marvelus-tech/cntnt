import { creditsForReels, LEGACY_CREDITS_PER_REEL } from "./reels.js";

/** Hybrid R33L billing SKUs (Dec 2026). */
export const BILLING_SKU_REEL_PACK = "reel_pack" as const;
export const BILLING_SKU_CREATOR_PACK = "creator_pack" as const;
export const BILLING_SKU_CREATOR_MONTHLY = "creator_monthly" as const;
export const BILLING_SKU_CREATOR_TOPUP = "creator_topup" as const;

/** @deprecated Legacy credit top-ups; webhook still fulfills. */
export const TOPUP_SKU_MINI = "topup_mini" as const;
export const TOPUP_SKU_BOOST = "topup_boost" as const;

export type BillingSku =
  | typeof BILLING_SKU_REEL_PACK
  | typeof BILLING_SKU_CREATOR_PACK
  | typeof BILLING_SKU_CREATOR_MONTHLY
  | typeof BILLING_SKU_CREATOR_TOPUP
  | typeof TOPUP_SKU_MINI
  | typeof TOPUP_SKU_BOOST;

export type CheckoutMode = "payment" | "subscription";

export interface BillingSkuDefinition {
  sku: BillingSku;
  name: string;
  priceUsdCents: number;
  reelsGranted: number;
  /** Display / policy hint for clean exports. */
  maxCleanExportSec: number;
  checkoutMode: CheckoutMode;
  requiresActiveCreatorMonthly: boolean;
  envPriceKey: string;
  blurb: string;
}

export const BILLING_SKU_CATALOG: Record<BillingSku, BillingSkuDefinition> = {
  [BILLING_SKU_REEL_PACK]: {
    sku: BILLING_SKU_REEL_PACK,
    name: "Reel Pack",
    priceUsdCents: 500,
    reelsGranted: 5,
    maxCleanExportSec: 30,
    checkoutMode: "payment",
    requiresActiveCreatorMonthly: false,
    envPriceKey: "STRIPE_PRICE_REEL_PACK",
    blurb: "5 clean reels up to 30s each ($1 per reel).",
  },
  [BILLING_SKU_CREATOR_PACK]: {
    sku: BILLING_SKU_CREATOR_PACK,
    name: "Creator Pack",
    priceUsdCents: 1200,
    reelsGranted: 15,
    maxCleanExportSec: 60,
    checkoutMode: "payment",
    requiresActiveCreatorMonthly: false,
    envPriceKey: "STRIPE_PRICE_CREATOR_PACK",
    blurb: "15 clean reels up to 60s each.",
  },
  [BILLING_SKU_CREATOR_MONTHLY]: {
    sku: BILLING_SKU_CREATOR_MONTHLY,
    name: "Creator Monthly",
    priceUsdCents: 1900,
    reelsGranted: 25,
    maxCleanExportSec: 60,
    checkoutMode: "subscription",
    requiresActiveCreatorMonthly: false,
    envPriceKey: "STRIPE_PRICE_CREATOR_MONTHLY",
    blurb: "25 clean reels up to 60s each month, caption presets, free re-exports while active.",
  },
  [BILLING_SKU_CREATOR_TOPUP]: {
    sku: BILLING_SKU_CREATOR_TOPUP,
    name: "Creator Top-Up",
    priceUsdCents: 600,
    reelsGranted: 10,
    maxCleanExportSec: 60,
    checkoutMode: "payment",
    requiresActiveCreatorMonthly: true,
    envPriceKey: "STRIPE_PRICE_CREATOR_TOPUP",
    blurb: "10 extra reels for active Creator Monthly subscribers.",
  },
  [TOPUP_SKU_MINI]: {
    sku: TOPUP_SKU_MINI,
    name: "Top-up Mini (legacy)",
    priceUsdCents: 500,
    reelsGranted: 0,
    maxCleanExportSec: 30,
    checkoutMode: "payment",
    requiresActiveCreatorMonthly: false,
    envPriceKey: "STRIPE_PRICE_TOPUP_MINI",
    blurb: "Legacy credit pack.",
  },
  [TOPUP_SKU_BOOST]: {
    sku: TOPUP_SKU_BOOST,
    name: "Top-up Boost (legacy)",
    priceUsdCents: 1500,
    reelsGranted: 0,
    maxCleanExportSec: 60,
    checkoutMode: "payment",
    requiresActiveCreatorMonthly: false,
    envPriceKey: "STRIPE_PRICE_TOPUP_BOOST",
    blurb: "Legacy credit pack.",
  },
};

export const HYBRID_BILLING_SKUS = [
  BILLING_SKU_REEL_PACK,
  BILLING_SKU_CREATOR_PACK,
  BILLING_SKU_CREATOR_MONTHLY,
  BILLING_SKU_CREATOR_TOPUP,
] as const;

export type HybridBillingSku = (typeof HYBRID_BILLING_SKUS)[number];

export function isBillingSku(raw: string | undefined): raw is BillingSku {
  return Boolean(raw && raw in BILLING_SKU_CATALOG);
}

export function catalogForSku(sku: BillingSku): BillingSkuDefinition {
  return BILLING_SKU_CATALOG[sku];
}

/** Credits to grant for reel-based SKUs (wallet still uses credits/reel mapping). */
export function creditsForBillingSku(sku: string): number | null {
  if (!isBillingSku(sku)) return null;
  if (sku === TOPUP_SKU_MINI) {
    return 100;
  }
  if (sku === TOPUP_SKU_BOOST) {
    return 350;
  }
  const def = BILLING_SKU_CATALOG[sku];
  if (def.reelsGranted > 0) {
    return creditsForReels(def.reelsGranted);
  }
  return null;
}

export function reelsGrantedForSku(sku: BillingSku): number {
  return BILLING_SKU_CATALOG[sku].reelsGranted;
}

export function stripePriceEnvKey(sku: BillingSku): string {
  return BILLING_SKU_CATALOG[sku].envPriceKey;
}

export function publicCatalogPayload() {
  return {
    free: {
      priceUsdCents: 0,
      reels: 0,
      blurb:
        "1 watermarked export up to 30s and unlimited browser previews. No card required.",
    },
    packs: HYBRID_BILLING_SKUS.map((sku) => {
      const def = BILLING_SKU_CATALOG[sku];
      return {
        sku: def.sku,
        name: def.name,
        priceUsdCents: def.priceUsdCents,
        priceLabel: `$${(def.priceUsdCents / 100).toFixed(def.priceUsdCents % 100 === 0 ? 0 : 2)}`,
        reelsGranted: def.reelsGranted,
        maxCleanExportSec: def.maxCleanExportSec,
        checkoutMode: def.checkoutMode,
        requiresActiveCreatorMonthly: def.requiresActiveCreatorMonthly,
        blurb: def.blurb,
        perReelUsd:
          def.reelsGranted > 0
            ? def.priceUsdCents / 100 / def.reelsGranted
            : null,
      };
    }),
    legacyCreditsPerReel: LEGACY_CREDITS_PER_REEL,
  };
}