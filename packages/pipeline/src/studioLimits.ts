/** Text documents for brief context (.txt, .md, .pdf, .docx). */
export const MAX_STUDIO_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** Single video, audio, or image in Studio. */
export const MAX_STUDIO_MEDIA_BYTES = 100 * 1024 * 1024;

/** Sum of media file sizes attached to one reel (not documents). */
export const MAX_STUDIO_MEDIA_TOTAL_BYTES = 250 * 1024 * 1024;

/** Inline base64 on `/api/media/house/prepare` (short voice notes). */
export const MAX_STUDIO_INLINE_BYTES = 15 * 1024 * 1024;

/** Server rejects inline base64 above this per asset on `/api/media/house/prepare`. */
export const MAX_STUDIO_SERVER_INLINE_BASE64_BYTES = 3 * 1024 * 1024;

/** Signed-in Studio: avoid large inline base64 in prepare JSON. */
export const MAX_STUDIO_SIGNED_INLINE_BASE64_BYTES = 2 * 1024 * 1024;

/** Guest (unsigned) reel media sent inline must stay under this total. */
export const MAX_STUDIO_GUEST_INLINE_TOTAL_BYTES = 3 * 1024 * 1024;

/** Client STT WAV inline only below this; larger WAV uses blob. */
export const MAX_STUDIO_STT_WAV_INLINE_BYTES = 512 * 1024;

/** Client preflight: `JSON.stringify(prepare body).length` must stay below this. */
export const MAX_STUDIO_PREPARE_JSON_CHARS = 1_000_000;

export const MAX_SOURCE_FILES = 6;

/** Default house reel length on the output timeline (free tier). */
export const TARGET_REEL_SECONDS = 60;

/** Hard cap for export / Remotion recipe duration until tier resolves higher. */
export const MAX_EXPORT_SECONDS = TARGET_REEL_SECONDS;

/**
 * Future: subscription tier may lower these per account.
 * @see docs/ingest-size-limit-options.md
 */
export const STUDIO_LIMITS_FOLLOWUP = {
  subscriptionTiers: true as const,
  durationCaps: true as const,
  dailyUploadGbCap: true as const,
  exportUpgradePrompt: true as const,
};

/**
 * Billing hooks only (not enforced in Stripe yet). Upload caps match MVP
 * numbers for all users until `resolveStudioUploadLimitsForTier` gates them.
 */
export const STUDIO_TIER_DURATION = {
  free: { targetReelSec: 60, maxExportSec: 60 },
  paid: { targetReelSec: 90, maxExportSec: 90 },
  paidLong: { targetReelSec: 180, maxExportSec: 180 },
} as const;

export const STUDIO_TIER_UPLOAD_BYTES = {
  free: {
    maxFileBytes: 50 * 1024 * 1024,
    maxTotalBytes: 150 * 1024 * 1024,
  },
  paid: {
    maxFileBytes: 100 * 1024 * 1024,
    maxTotalBytes: 250 * 1024 * 1024,
  },
} as const;

export function mbFromBytes(bytes: number): number {
  return Math.round(bytes / (1024 * 1024));
}