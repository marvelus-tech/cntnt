import { del, list } from "@vercel/blob";
import { hasBlobToken } from "./mediaJobs.js";

export interface BlobPurgeStats {
  scanned: number;
  deleted: number;
  notFound: number;
}

export class BlobDeletionError extends Error {
  constructor(
    message: string,
    readonly ref: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "BlobDeletionError";
  }
}

export class BlobPurgeFailedError extends Error {
  constructor(
    message: string,
    readonly failures: BlobDeletionError[],
    readonly stats: BlobPurgeStats,
  ) {
    super(message);
    this.name = "BlobPurgeFailedError";
  }
}

export function isBlobNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  if (message.includes("not found") || message.includes("404")) return true;
  if ("status" in error && error.status === 404) return true;
  if ("statusCode" in error && error.statusCode === 404) return true;
  return false;
}

export async function deleteBlobRefStrict(
  ref: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<"deleted" | "not_found" | "skipped"> {
  if (!ref.trim()) return "skipped";
  if (!hasBlobToken(env)) return "skipped";
  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  try {
    await del(ref.startsWith("http") ? ref : ref, { token });
    return "deleted";
  } catch (error) {
    if (isBlobNotFoundError(error)) return "not_found";
    throw new BlobDeletionError(`Could not delete blob ${ref}`, ref, error);
  }
}

/** Delete every object under a prefix; fails on non-404 delete errors. */
export async function deleteBlobPrefixStrict(
  prefix: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<BlobPurgeStats> {
  const stats: BlobPurgeStats = { scanned: 0, deleted: 0, notFound: 0 };
  if (!hasBlobToken(env)) return stats;

  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  const failures: BlobDeletionError[] = [];
  let cursor: string | undefined;

  do {
    const page = await list({ token, prefix, limit: 500, cursor });
    for (const blob of page.blobs) {
      stats.scanned += 1;
      try {
        await del(blob.url, { token });
        stats.deleted += 1;
      } catch (error) {
        if (isBlobNotFoundError(error)) {
          stats.notFound += 1;
        } else {
          failures.push(
            new BlobDeletionError(
              `Could not delete ${blob.pathname ?? blob.url}`,
              blob.pathname ?? blob.url,
              error,
            ),
          );
        }
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  if (failures.length > 0) {
    throw new BlobPurgeFailedError(
      `Blob purge failed under ${prefix}`,
      failures,
      stats,
    );
  }
  return stats;
}