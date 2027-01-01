import { hasPostgres, sql } from "./postgres.js";
import { mediaJobOwnersTableReady } from "./postgresSchema.js";

export async function registerMediaJobOwner(
  jobId: string,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  if (!(await mediaJobOwnersTableReady(env))) return;
  await sql`
    INSERT INTO media_job_owners (job_id, user_id)
    VALUES (${jobId}, ${userId})
    ON CONFLICT (job_id) DO NOTHING
  `;
}

export async function jobIdsOwnedByUserFromTable(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Set<string>> {
  const ids = new Set<string>();
  if (!hasPostgres(env)) return ids;
  if (!(await mediaJobOwnersTableReady(env))) return ids;
  const { rows } = await sql<{ job_id: string }>`
    SELECT job_id FROM media_job_owners WHERE user_id = ${userId}
  `;
  for (const row of rows) ids.add(row.job_id);
  return ids;
}

export async function assertJobOwnedByUser(
  jobId: string,
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  if (!(await mediaJobOwnersTableReady(env))) return true;
  const { rows } = await sql<{ user_id: string }>`
    SELECT user_id FROM media_job_owners WHERE job_id = ${jobId} LIMIT 1
  `;
  const row = rows[0];
  if (!row) return true;
  return row.user_id === userId;
}