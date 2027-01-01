import { createHash, randomBytes } from "node:crypto";
import { hasPostgres, sql } from "./postgres.js";

/** Prefix for newly issued API keys (display name: R33L). */
export const API_KEY_PREFIX = "soshl_";

/** Legacy prefix; verified alongside `soshl_` for one release. */
export const LEGACY_API_KEY_PREFIX = "cntnt_";

export function isApiKeyBearerSecret(secret: string): boolean {
  return (
    secret.startsWith(API_KEY_PREFIX) ||
    secret.startsWith(LEGACY_API_KEY_PREFIX)
  );
}

function stripApiKeyPrefix(secret: string): string {
  if (secret.startsWith(API_KEY_PREFIX)) {
    return secret.slice(API_KEY_PREFIX.length);
  }
  if (secret.startsWith(LEGACY_API_KEY_PREFIX)) {
    return secret.slice(LEGACY_API_KEY_PREFIX.length);
  }
  return secret;
}

export function hashApiKey(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function apiKeyDisplayPrefix(secret: string): string {
  return stripApiKeyPrefix(secret).slice(0, 8);
}

function newKeySecret(): string {
  return `${API_KEY_PREFIX}${randomBytes(24).toString("base64url")}`;
}

export interface ApiKeyListItem {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export async function createApiKey(
  userId: string,
  name: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ id: string; secret: string; keyPrefix: string } | null> {
  if (!hasPostgres(env)) return null;
  const secret = newKeySecret();
  const keyHash = hashApiKey(secret);
  const keyPrefix = apiKeyDisplayPrefix(secret);
  const id = `key_${randomBytes(8).toString("hex")}`;
  const label = name.trim() || "default";
  await sql`
    INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash)
    VALUES (${id}, ${userId}, ${label}, ${keyPrefix}, ${keyHash})
  `;
  return { id, secret, keyPrefix };
}

export async function listApiKeys(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ApiKeyListItem[]> {
  if (!hasPostgres(env)) return [];
  const { rows } = await sql<{
    id: string;
    name: string;
    key_prefix: string;
    created_at: Date;
    revoked_at: Date | null;
  }>`
    SELECT id, name, key_prefix, created_at, revoked_at
    FROM api_keys
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
  `;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.key_prefix,
    createdAt: r.created_at.toISOString(),
    revokedAt: r.revoked_at?.toISOString() ?? null,
  }));
}

export async function revokeApiKey(
  userId: string,
  keyId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return false;
  const { rowCount } = await sql`
    UPDATE api_keys
    SET revoked_at = NOW()
    WHERE id = ${keyId} AND user_id = ${userId} AND revoked_at IS NULL
  `;
  return (rowCount ?? 0) > 0;
}

export interface ApiKeyUser {
  kind: "apiKey";
  userId: string;
  email: string;
  keyId: string;
  accountEpoch?: string;
}

export async function resolveApiKeyBearer(
  bearerSecret: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ApiKeyUser | null> {
  if (!hasPostgres(env)) return null;
  if (!isApiKeyBearerSecret(bearerSecret)) return null;
  const keyHash = hashApiKey(bearerSecret);
  const { rows } = await sql<{
    id: string;
    user_id: string;
    email: string;
    account_epoch: string | null;
  }>`
    SELECT k.id, k.user_id, u.email, u.account_epoch
    FROM api_keys k
    INNER JOIN users u ON u.id = k.user_id
    WHERE k.key_hash = ${keyHash} AND k.revoked_at IS NULL
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    kind: "apiKey",
    userId: row.user_id,
    email: row.email,
    keyId: row.id,
    accountEpoch: row.account_epoch ?? undefined,
  };
}