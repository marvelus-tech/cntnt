import { hasPostgres, sql } from "./postgres.js";

const cache = new Map<string, boolean>();

async function columnExists(
  table: string,
  column: string,
  env: NodeJS.ProcessEnv,
): Promise<boolean> {
  const key = `${table}.${column}`;
  if (cache.has(key)) return cache.get(key)!;
  if (!hasPostgres(env)) {
    cache.set(key, false);
    return false;
  }
  const { rows } = await sql<{ column_name: string }>`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ${table}
      AND column_name = ${column}
    LIMIT 1
  `;
  const exists = Boolean(rows[0]);
  cache.set(key, exists);
  return exists;
}

async function tableExists(
  table: string,
  env: NodeJS.ProcessEnv,
): Promise<boolean> {
  const key = `table:${table}`;
  if (cache.has(key)) return cache.get(key)!;
  if (!hasPostgres(env)) {
    cache.set(key, false);
    return false;
  }
  const { rows } = await sql<{ table_name: string }>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = ${table}
    LIMIT 1
  `;
  const exists = Boolean(rows[0]);
  cache.set(key, exists);
  return exists;
}

export async function usersDeletionInProgressColumnReady(
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return columnExists("users", "deletion_in_progress_at", env);
}

export async function usersDeletionInventoryColumnReady(
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return columnExists("users", "deletion_inventory", env);
}

export async function usersAccountEpochColumnReady(
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return columnExists("users", "account_epoch", env);
}

export async function mediaJobOwnersTableReady(
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return tableExists("media_job_owners", env);
}

/** Minimum schema for account deletion (007+009). */
export async function accountDeletionSchemaReady(
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return (
    (await usersDeletionInProgressColumnReady(env)) &&
    (await usersDeletionInventoryColumnReady(env))
  );
}

export function clearPostgresSchemaCacheForTests(): void {
  cache.clear();
}