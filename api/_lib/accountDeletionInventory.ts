import { dropboxUserKey } from "./dropboxOAuth.js";
import { readMediaJobByIdStrict } from "./mediaJobs.js";
import { listStudioExports } from "./mediaJobHistory.js";
import { hasPostgres, sql } from "./postgres.js";
import {
  usersDeletionInventoryColumnReady,
} from "./postgresSchema.js";
import {
  mediaJobJsonPath,
  mediaOutputPath,
  resolveTrustedJobsForDeletion,
  type TrustedJobResolution,
} from "./userMediaInventory.js";
import { isBlobNotFoundError } from "./blobErrors.js";
import { BlobDeletionError } from "./userBlobPurge.js";

export interface AccountDeletionInventory {
  userId: string;
  blobPrefixes: string[];
  jobIds: string[];
  jobJsonPaths: string[];
  outputPaths: string[];
  outputUrls: string[];
  dropboxTokenPath: string | null;
  blockedJobs: TrustedJobResolution["blockedJobIds"];
  legacyUnverifiedJobIds: string[];
  builtAt: string;
}

export function userBlobPrefixes(userId: string): string[] {
  return [
    `studio-uploads/${userId}/`,
    `house-stt/${userId}/`,
    `house-audio/${userId}/`,
    `runs/${userId}/`,
    `media-jobs/${userId}/`,
  ];
}

export async function loadPersistedDeletionInventory(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AccountDeletionInventory | null> {
  if (!hasPostgres(env)) return null;
  if (!(await usersDeletionInventoryColumnReady(env))) return null;
  const { rows } = await sql<{ deletion_inventory: AccountDeletionInventory | null }>`
    SELECT deletion_inventory FROM users WHERE id = ${userId} LIMIT 1
  `;
  const raw = rows[0]?.deletion_inventory;
  if (!raw || typeof raw !== "object") return null;
  return raw as AccountDeletionInventory;
}

export async function persistDeletionInventory(
  userId: string,
  inventory: AccountDeletionInventory,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  if (!(await usersDeletionInventoryColumnReady(env))) {
    throw new Error("DELETION_INVENTORY_COLUMN_MISSING");
  }
  await sql`
    UPDATE users
    SET deletion_inventory = ${JSON.stringify(inventory)}::jsonb
    WHERE id = ${userId}
  `;
}

export async function buildDeletionInventory(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AccountDeletionInventory> {
  const resolved = await resolveTrustedJobsForDeletion(userId, env);
  if (resolved.blockedJobIds.length > 0) {
    const detail = resolved.blockedJobIds.map((b) => `${b.jobId}: ${b.reason}`);
    const err = new Error(
      `Some jobs failed ownership checks: ${detail.join("; ")}`,
    ) as Error & { ownershipBlocked?: string[] };
    err.ownershipBlocked = detail;
    throw err;
  }

  const jobJsonPaths = resolved.approvedJobIds.map(mediaJobJsonPath);
  const outputPaths = resolved.approvedJobIds.map(mediaOutputPath);
  const outputUrls = new Set<string>();

  for (const row of await listStudioExports(userId, env)) {
    if (row.outputMp4Url) outputUrls.add(row.outputMp4Url);
  }

  for (const jobId of resolved.approvedJobIds) {
    try {
      const job = await readMediaJobByIdStrict(jobId, env);
      if (job?.outputMp4Url) outputUrls.add(job.outputMp4Url);
    } catch (error) {
      if (!isBlobNotFoundError(error)) {
        throw new BlobDeletionError(
          `Could not read job ${jobId} for output inventory`,
          mediaJobJsonPath(jobId),
          error,
        );
      }
    }
  }

  return {
    userId,
    blobPrefixes: userBlobPrefixes(userId),
    jobIds: resolved.approvedJobIds,
    jobJsonPaths,
    outputPaths,
    outputUrls: [...outputUrls],
    dropboxTokenPath: `dropbox-tokens/${dropboxUserKey(userId)}.json`,
    blockedJobs: resolved.blockedJobIds,
    legacyUnverifiedJobIds: resolved.legacyUnverifiedJobIds,
    builtAt: new Date().toISOString(),
  };
}

export async function ensureDeletionInventory(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AccountDeletionInventory> {
  const existing = await loadPersistedDeletionInventory(userId, env);
  if (existing && existing.userId === userId) return existing;
  const built = await buildDeletionInventory(userId, email, env);
  await persistDeletionInventory(userId, built, env);
  return built;
}