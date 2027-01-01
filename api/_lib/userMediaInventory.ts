import { readMediaJobByIdStrict } from "./mediaJobs.js";
import { listStudioExports } from "./mediaJobHistory.js";
import {
  assertJobOwnedByUser,
  jobIdsOwnedByUserFromTable,
} from "./mediaJobOwners.js";
import { hasPostgres, sql } from "./postgres.js";
import { isBlobNotFoundError } from "./blobErrors.js";
import { BlobDeletionError } from "./userBlobPurge.js";

export interface TrustedJobResolution {
  /** Safe to delete for this user. */
  approvedJobIds: string[];
  /** In DB trust lists but ownership conflicts; never delete. */
  blockedJobIds: { jobId: string; reason: string }[];
  /** Known server associations without ownerUserId on blob and no media_job_owners row (legacy). */
  legacyUnverifiedJobIds: string[];
}

export async function collectTrustedJobIdsFromDatabase(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const row of await listStudioExports(userId, env)) {
    ids.add(row.jobId);
  }
  for (const id of await jobIdsOwnedByUserFromTable(userId, env)) {
    ids.add(id);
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

/**
 * Resolve trusted DB job ids using server records and optional ownerUserId on the job blob only.
 */
export async function resolveTrustedJobsForDeletion(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TrustedJobResolution> {
  const trusted = await collectTrustedJobIdsFromDatabase(userId, env);
  const approvedJobIds: string[] = [];
  const blockedJobIds: { jobId: string; reason: string }[] = [];
  const legacyUnverifiedJobIds: string[] = [];

  for (const jobId of trusted) {
    const ownedInTable = await assertJobOwnedByUser(jobId, userId, env);
    if (!ownedInTable) {
      blockedJobIds.push({
        jobId,
        reason: "media_job_owners lists a different user",
      });
      continue;
    }

    let job: Awaited<ReturnType<typeof readMediaJobByIdStrict>>;
    try {
      job = await readMediaJobByIdStrict(jobId, env);
    } catch (error) {
      throw new BlobDeletionError(
        `Could not read job ${jobId} while building deletion inventory`,
        `media-jobs/${jobId}.json`,
        error,
      );
    }

    if (!job) {
      approvedJobIds.push(jobId);
      continue;
    }

    if (job.ownerUserId && job.ownerUserId !== userId) {
      blockedJobIds.push({
        jobId,
        reason: "job.ownerUserId does not match the signed-in account",
      });
      continue;
    }

    if (!job.ownerUserId) {
      legacyUnverifiedJobIds.push(jobId);
    }
    approvedJobIds.push(jobId);
  }

  return { approvedJobIds, blockedJobIds, legacyUnverifiedJobIds };
}

export function mediaJobJsonPath(jobId: string): string {
  return `media-jobs/${jobId}.json`;
}

export function mediaOutputPath(jobId: string): string {
  return `media-outputs/${jobId}.mp4`;
}