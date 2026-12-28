import { hasPostgres, sql } from "./postgres.js";
import {
  accountDeletionSchemaReady,
  usersDeletionInProgressColumnReady,
} from "./postgresSchema.js";

export async function userRowExists(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  const { rows } = await sql<{ id: string }>`
    SELECT id FROM users WHERE id = ${userId} LIMIT 1
  `;
  return Boolean(rows[0]);
}

export async function isDeletionInProgress(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return false;
  if (!(await usersDeletionInProgressColumnReady(env))) return false;
  const { rows } = await sql<{ deletion_in_progress_at: Date | null }>`
    SELECT deletion_in_progress_at FROM users WHERE id = ${userId} LIMIT 1
  `;
  return Boolean(rows[0]?.deletion_in_progress_at);
}

export async function userMayUseProduct(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  const { rows } = await sql<{ id: string; deletion_in_progress_at: Date | null }>`
    SELECT id, deletion_in_progress_at FROM users WHERE id = ${userId} LIMIT 1
  `;
  const row = rows[0];
  if (!row) return false;
  if (!(await usersDeletionInProgressColumnReady(env))) return true;
  return row.deletion_in_progress_at == null;
}

export async function userMayPersistMedia(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return userMayUseProduct(userId, env);
}

export async function beginAccountDeletion(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
  }
  if (!(await accountDeletionSchemaReady(env))) {
    throw new Error("ACCOUNT_DELETION_MIGRATIONS_REQUIRED");
  }
  const { rows } = await sql<{ id: string }>`
    UPDATE users
    SET deletion_in_progress_at = COALESCE(deletion_in_progress_at, NOW())
    WHERE id = ${userId}
    RETURNING id
  `;
  if (!rows[0]) {
    throw new Error("USER_NOT_FOUND");
  }
}

export async function finalizeDeletedAccount(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
  }
  await sql`DELETE FROM users WHERE id = ${userId}`;
}