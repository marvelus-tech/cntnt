import { hasPostgres, sql } from "./postgres.js";

export class AccountDeletedError extends Error {
  constructor() {
    super("ACCOUNT_DELETED");
    this.name = "AccountDeletedError";
  }
}

export class AccountDeletionInProgressError extends Error {
  constructor() {
    super("ACCOUNT_DELETION_IN_PROGRESS");
    this.name = "AccountDeletionInProgressError";
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function isEmailInDeletedRegistry(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return false;
  const normalized = normalizeEmail(email);
  const { rows } = await sql<{ user_id: string }>`
    SELECT user_id FROM deleted_account_registry
    WHERE email_normalized = ${normalized}
    LIMIT 1
  `;
  return Boolean(rows[0]);
}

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
  const { rows } = await sql<{ deletion_in_progress_at: Date | null }>`
    SELECT deletion_in_progress_at FROM users WHERE id = ${userId} LIMIT 1
  `;
  return Boolean(rows[0]?.deletion_in_progress_at);
}

/** Active signed-in users may use the product; deleted or mid-deletion users may not. */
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
  return row.deletion_in_progress_at == null;
}

export async function userMayPersistMedia(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  return userMayUseProduct(userId, env);
}

export async function assertEmailMayRegister(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (await isEmailInDeletedRegistry(email, env)) {
    throw new AccountDeletedError();
  }
}

export async function beginAccountDeletion(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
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

export async function clearAccountDeletionInProgress(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  await sql`
    UPDATE users
    SET deletion_in_progress_at = NULL
    WHERE id = ${userId}
  `;
}

export async function finalizeDeletedAccount(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
  }
  const normalized = normalizeEmail(email);
  await sql`
    INSERT INTO deleted_account_registry (user_id, email_normalized)
    VALUES (${userId}, ${normalized})
    ON CONFLICT (user_id) DO NOTHING
  `;
  await sql`DELETE FROM users WHERE id = ${userId}`;
}