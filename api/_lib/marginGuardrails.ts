const MS_PER_DAY = 86_400_000;

export const MARGIN_PREPARE_DAILY_LIMIT = 30;
export const MARGIN_PREVIEW_PROXY_DAILY_LIMIT = 30;
export const MARGIN_JOB_FREE_REEXPORTS_PER_24H = 3;
export const MARGIN_JOB_REEXPORT_WINDOW_MS = MS_PER_DAY;
export const MARGIN_FREE_WATERMARK_MAX_SECONDS = 30;
export const MARGIN_FREE_WATERMARKED_DAILY_GLOBAL_CAP = 200;

export const MARGIN_BLOB_RETENTION_UPLOAD_MS = 30 * MS_PER_DAY;
export const MARGIN_BLOB_RETENTION_PREVIEW_MS = 7 * MS_PER_DAY;

/** Finished customer exports under `media-outputs/` are not deleted by the cron job. */
export const BLOB_RETENTION_DOC = {
  studioUploadsDays: 30,
  mediaUploadsDays: 30,
  mediaPreviewDays: 7,
  mediaOutputsDays: "90+ (manual / future policy; cron skips)",
} as const;

export interface BlobCleanupRule {
  prefix: string;
  maxAgeMs: number;
}

export function marginBlobCleanupRules(
  env: NodeJS.ProcessEnv = process.env,
): BlobCleanupRule[] {
  const uploadDays = parsePositiveInt(env.MARGIN_BLOB_UPLOAD_RETENTION_DAYS, 30);
  const previewDays = parsePositiveInt(env.MARGIN_BLOB_PREVIEW_RETENTION_DAYS, 7);
  const uploadMs = uploadDays * MS_PER_DAY;
  const previewMs = previewDays * MS_PER_DAY;
  return [
    { prefix: "studio-uploads/", maxAgeMs: uploadMs },
    { prefix: "media-uploads/", maxAgeMs: uploadMs },
    { prefix: "house-stt/", maxAgeMs: uploadMs },
    { prefix: "house-audio/", maxAgeMs: uploadMs },
    { prefix: "media-preview/", maxAgeMs: previewMs },
  ];
}

export function marginPrepareDailyLimit(env: NodeJS.ProcessEnv = process.env): number {
  return parsePositiveInt(env.MARGIN_PREPARE_DAILY_LIMIT, MARGIN_PREPARE_DAILY_LIMIT);
}

export function marginPreviewProxyDailyLimit(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveInt(
    env.MARGIN_PREVIEW_PROXY_DAILY_LIMIT,
    MARGIN_PREVIEW_PROXY_DAILY_LIMIT,
  );
}

export function marginFreeWatermarkedDailyGlobalCap(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveInt(
    env.MARGIN_FREE_WATERMARKED_DAILY_GLOBAL_CAP,
    MARGIN_FREE_WATERMARKED_DAILY_GLOBAL_CAP,
  );
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function utcDayString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}