import { get, list } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";
import { hasBlobToken, type MediaJob } from "./mediaJobs.js";
import { listStudioExports } from "./mediaJobHistory.js";
import { hasPostgres, sql } from "./postgres.js";

const MEDIA_JOB_BLOB_PREFIX = "media-jobs/mj_";

export function userOwnedBlobMarkers(userId: string): string[] {
  return [
    `studio-uploads/${userId}/`,
    `house-stt/${userId}/`,
    `house-audio/${userId}/`,
    `runs/${userId}/`,
    `media-jobs/${userId}/`,
  ];
}

export function recipeJsonBelongsToUser(
  recipe: unknown,
  userId: string,
): boolean {
  const markers = userOwnedBlobMarkers(userId);
  const text = JSON.stringify(recipe ?? {});
  return markers.some((marker) => text.includes(marker));
}

export function mediaJobBelongsToUser(
  job: MediaJob,
  userId: string,
  trustedJobIds: ReadonlySet<string>,
): boolean {
  if (trustedJobIds.has(job.id)) return true;
  return recipeJsonBelongsToUser(job.recipe, userId);
}

export async function collectTrustedJobIdsFromDatabase(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const row of await listStudioExports(userId, env)) {
    ids.add(row.jobId);
  }
  if (!hasPostgres(env)) return ids;

  const { rows: reexports } = await sql<{ job_id: string }>`
    SELECT DISTINCT job_id FROM margin_job_reexports WHERE user_id = ${userId}
  `;
  for (const row of reexports) ids.add(row.job_id);

  const { rows: trialRows } = await sql<{ free_watermarked_export_job_id: string | null }>`
    SELECT free_watermarked_export_job_id FROM users WHERE id = ${userId} LIMIT 1
  `;
  const trialJob = trialRows[0]?.free_watermarked_export_job_id;
  if (trialJob) ids.add(trialJob);

  const { rows: ledgerRows } = await sql<{ job_id: string | null }>`
    SELECT DISTINCT metadata->>'jobId' AS job_id
    FROM credit_ledger
    WHERE user_id = ${userId}
      AND metadata->>'jobId' IS NOT NULL
  `;
  for (const row of ledgerRows) {
    if (row.job_id) ids.add(row.job_id);
  }

  return ids;
}

async function readMediaJobBlob(
  pathname: string,
): Promise<MediaJob | undefined> {
  try {
    const result = await get(pathname, { access: blobAccess() });
    if (!result?.stream) return undefined;
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as MediaJob;
  } catch {
    return undefined;
  }
}

/**
 * Discover media-jobs/mj_*.json blobs and keep only those owned by this user.
 */
export async function discoverOwnedMediaJobIds(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  trustedIds: ReadonlySet<string> = new Set(),
): Promise<Set<string>> {
  const owned = new Set<string>(trustedIds);
  if (!hasBlobToken(env)) return owned;

  const token = env.BLOB_READ_WRITE_TOKEN!.trim();
  let cursor: string | undefined;
  do {
    const page = await list({
      token,
      prefix: MEDIA_JOB_BLOB_PREFIX,
      limit: 500,
      cursor,
    });
    for (const blob of page.blobs) {
      const pathname = blob.pathname ?? "";
      if (!pathname.startsWith("media-jobs/mj_") || !pathname.endsWith(".json")) {
        continue;
      }
      const id = pathname.slice("media-jobs/".length, -".json".length);
      if (owned.has(id)) continue;
      const job = await readMediaJobBlob(pathname);
      if (!job) continue;
      if (mediaJobBelongsToUser(job, userId, trustedIds)) {
        owned.add(id);
      }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  return owned;
}

export async function collectAllOwnedJobIds(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Set<string>> {
  const trusted = await collectTrustedJobIdsFromDatabase(userId, env);
  return discoverOwnedMediaJobIds(userId, env, trusted);
}

export function mediaJobJsonPath(jobId: string): string {
  return `media-jobs/${jobId}.json`;
}

export function mediaOutputPath(jobId: string): string {
  return `media-outputs/${jobId}.mp4`;
}