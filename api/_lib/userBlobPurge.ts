import { del, list } from "@vercel/blob";
import { hasBlobToken } from "./mediaJobs.js";

export interface BlobPurgeStats {
  scanned: number;
  deleted: number;
  errors: number;
}

/** Delete every object under a Blob prefix (paginated list). */
export async function deleteBlobPrefix(
  prefix: string,
  env: NodeJS.ProcessEnv = process.env,
  stats: BlobPurgeStats = { scanned: 0, deleted: 0, errors: 0 },
): Promise<BlobPurgeStats> {
  if (!hasBlobToken(env)) return stats;
  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  let cursor: string | undefined;
  do {
    const page = await list({ token, prefix, limit: 500, cursor });
    for (const blob of page.blobs) {
      stats.scanned += 1;
      try {
        await del(blob.url, { token });
        stats.deleted += 1;
      } catch {
        stats.errors += 1;
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return stats;
}

/** Best-effort delete of one blob by URL or pathname. */
export async function deleteBlobRef(
  ref: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasBlobToken(env) || !ref.trim()) return;
  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  try {
    await del(ref.startsWith("http") ? ref : ref, { token });
  } catch {
    /* already gone */
  }
}