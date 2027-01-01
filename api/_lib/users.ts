import { createHmac, randomUUID } from "node:crypto";
import { ensureWallet } from "./credits.js";
import { hasPostgres, sql } from "./postgres.js";

/** Legacy deterministic id (pre–account-instance auth). Used only for existing rows. */
export function legacyUserIdFromEmail(email: string): string {
  return createHmac("sha256", "cntnt-user")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
}

export function newUserId(): string {
  return `usr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function newAccountEpoch(): string {
  return randomUUID();
}

export interface UserAuthRecord {
  id: string;
  email: string;
  accountEpoch: string;
}

export async function getUserAuthById(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<UserAuthRecord | null> {
  if (!hasPostgres(env)) return null;
  const { rows } = await sql<{
    id: string;
    email: string;
    account_epoch: string | null;
  }>`
    SELECT id, email, account_epoch FROM users WHERE id = ${userId} LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    accountEpoch: row.account_epoch ?? "",
  };
}

export async function findOrCreateUserByEmail(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<UserAuthRecord> {
  const normalized = email.trim().toLowerCase();
  if (!hasPostgres(env)) {
    return {
      id: legacyUserIdFromEmail(normalized),
      email: normalized,
      accountEpoch: "dev",
    };
  }

  const existing = await sql<{
    id: string;
    email: string;
    account_epoch: string | null;
  }>`
    SELECT id, email, account_epoch FROM users WHERE email = ${normalized} LIMIT 1
  `;
  if (existing.rows[0]) {
    const row = existing.rows[0];
    return {
      id: row.id,
      email: row.email,
      accountEpoch: row.account_epoch ?? "",
    };
  }

  const id = newUserId();
  const accountEpoch = newAccountEpoch();
  await sql`
    INSERT INTO users (id, email, account_epoch)
    VALUES (${id}, ${normalized}, ${accountEpoch})
  `;
  await ensureWallet(id, env);
  return { id, email: normalized, accountEpoch };
}

/**
 * Ensure a user row exists for a known id (e.g. Stripe metadata). Preserves account_epoch on conflict.
 */
export async function upsertUser(
  userId: string,
  email: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  const normalized = email?.trim().toLowerCase();
  if (normalized) {
    const accountEpoch = newAccountEpoch();
    await sql`
      INSERT INTO users (id, email, account_epoch)
      VALUES (${userId}, ${normalized}, ${accountEpoch})
      ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email
    `;
  }
  await ensureWallet(userId, env);
}