import { del, list } from "@vercel/blob";
import { marginBlobCleanupRules, type BlobCleanupRule } from "./marginGuardrails.js";
import { hasBlobToken } from "./mediaJobs.js";

export interface BlobCleanupStats {
  scanned: number;
  deleted: number;
  errors: number;
  prefixes: Record<string, { scanned: number; deleted: number }>;
}

async function purgePrefix(
  rule: BlobCleanupRule,
  token: string,
  cutoffMs: number,
  stats: BlobCleanupStats,
): Promise<void> {
  const bucket = { scanned: 0, deleted: 0 };
  stats.prefixes[rule.prefix] = bucket;
  let cursor: string | undefined;
  do {
    const page = await list({
      token,
      prefix: rule.prefix,
      limit: 500,
      cursor,
    });
    for (const blob of page.blobs) {
      bucket.scanned += 1;
      stats.scanned += 1;
      const uploaded = new Date(blob.uploadedAt).getTime();
      if (!Number.isFinite(uploaded) || uploaded >= cutoffMs) continue;
      try {
        await del(blob.url, { token });
        bucket.deleted += 1;
        stats.deleted += 1;
      } catch {
        stats.errors += 1;
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}

/** Delete stale Blob objects for configured prefixes (export outputs are skipped). */
export async function runMarginBlobCleanup(
  env: NodeJS.ProcessEnv = process.env,
): Promise<BlobCleanupStats> {
  const stats: BlobCleanupStats = {
    scanned: 0,
    deleted: 0,
    errors: 0,
    prefixes: {},
  };
  if (!hasBlobToken(env)) return stats;

  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  const now = Date.now();
  for (const rule of marginBlobCleanupRules(env)) {
    const cutoffMs = now - rule.maxAgeMs;
    await purgePrefix(rule, token, cutoffMs, stats);
  }
  return stats;
}