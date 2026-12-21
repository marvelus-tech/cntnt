import { hasPostgres, sql } from "./postgres.js";

export interface FreeWatermarkedTrialState {
  available: boolean;
  usedAt: string | null;
  jobId: string | null;
}

export async function getFreeWatermarkedTrialState(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FreeWatermarkedTrialState> {
  if (!hasPostgres(env)) {
    return { available: true, usedAt: null, jobId: null };
  }
  const { rows } = await sql<{
    free_watermarked_export_used_at: Date | null;
    free_watermarked_export_job_id: string | null;
  }>`
    SELECT free_watermarked_export_used_at, free_watermarked_export_job_id
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;
  const usedAt = rows[0]?.free_watermarked_export_used_at;
  return {
    available: !usedAt,
    usedAt:
      usedAt instanceof Date ? usedAt.toISOString() : usedAt ? String(usedAt) : null,
    jobId: rows[0]?.free_watermarked_export_job_id ?? null,
  };
}

/** Reserve the one-time free watermarked export slot (idempotent per job). */
export async function consumeFreeWatermarkedTrial(
  userId: string,
  jobId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<"consumed" | "already_used"> {
  if (!hasPostgres(env)) return "consumed";

  const { rows: jobRows } = await sql<{ id: string }>`
    SELECT id FROM users
    WHERE id = ${userId} AND free_watermarked_export_job_id = ${jobId}
    LIMIT 1
  `;
  if (jobRows[0]) return "consumed";

  const { rows } = await sql<{ id: string }>`
    UPDATE users
    SET
      free_watermarked_export_used_at = NOW(),
      free_watermarked_export_job_id = ${jobId}
    WHERE id = ${userId} AND free_watermarked_export_used_at IS NULL
    RETURNING id
  `;
  return rows[0] ? "consumed" : "already_used";
}

/** Restore trial when a watermarked export fails after reserving the slot. */
export async function restoreFreeWatermarkedTrial(
  userId: string,
  jobId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;

  const { rows } = await sql<{ id: string }>`
    UPDATE users
    SET
      free_watermarked_export_used_at = NULL,
      free_watermarked_export_job_id = NULL
    WHERE id = ${userId} AND free_watermarked_export_job_id = ${jobId}
    RETURNING id
  `;
  return Boolean(rows[0]);
}