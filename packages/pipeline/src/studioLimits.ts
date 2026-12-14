/** Text documents for brief context (.txt, .md, .pdf, .docx). */
export const MAX_STUDIO_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** Single video, audio, or image in Studio. */
export const MAX_STUDIO_MEDIA_BYTES = 100 * 1024 * 1024;

/** Sum of media file sizes attached to one reel (not documents). */
export const MAX_STUDIO_MEDIA_TOTAL_BYTES = 250 * 1024 * 1024;

/** Inline base64 on `/api/media/house/prepare` (short voice notes). */
export const MAX_STUDIO_INLINE_BYTES = 15 * 1024 * 1024;

export const MAX_SOURCE_FILES = 6;

/**
 * Future: subscription tier may lower these per account.
 * @see docs/ingest-size-limit-options.md
 */
export const STUDIO_LIMITS_FOLLOWUP = {
  subscriptionTiers: true as const,
  durationCaps: true as const,
  dailyUploadGbCap: true as const,
};

export function mbFromBytes(bytes: number): number {
  return Math.round(bytes / (1024 * 1024));
}