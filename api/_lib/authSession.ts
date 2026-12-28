import { createHmac, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { hasPostgres } from "./postgres.js";
import { usersAccountEpochColumnReady } from "./postgresSchema.js";
import {
  getUserAuthById,
  legacyUserIdFromEmail,
  type UserAuthRecord,
} from "./users.js";

export const SESSION_COOKIE = "cntnt_session";
const SESSION_DAYS = 30;
const MAGIC_LINK_MINUTES = 20;

export interface SessionPayload {
  email: string;
  userId: string;
  exp: number;
  /** Present on cookies issued after migration 010; required when DB has account_epoch. */
  accountEpoch?: string;
}

export interface MagicLinkPayload {
  email: string;
  exp: number;
}

function secret(env: NodeJS.ProcessEnv): string | undefined {
  const v = env.AUTH_SESSION_SECRET?.trim();
  return v || undefined;
}

function b64url(data: string): string {
  return Buffer.from(data, "utf8").toString("base64url");
}

function fromB64url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

function sign(payloadB64: string, env: NodeJS.ProcessEnv): string | null {
  const s = secret(env);
  if (!s) return null;
  return createHmac("sha256", s).update(payloadB64).digest("base64url");
}

function pack<T extends object>(payload: T, env: NodeJS.ProcessEnv): string | null {
  const payloadB64 = b64url(JSON.stringify(payload));
  const sig = sign(payloadB64, env);
  if (!sig) return null;
  return `${payloadB64}.${sig}`;
}

function unpack<T>(
  token: string,
  env: NodeJS.ProcessEnv,
): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;
  const expected = sign(payloadB64, env);
  if (!expected) return null;
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(fromB64url(payloadB64)) as T & { exp?: number };
    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** @deprecated Use DB-backed user ids via findOrCreateUserByEmail. */
export function userIdFromEmail(email: string): string {
  return legacyUserIdFromEmail(email);
}

export function createMagicLinkToken(
  email: string,
  env: NodeJS.ProcessEnv,
): string | null {
  const exp = Date.now() + MAGIC_LINK_MINUTES * 60 * 1000;
  return pack<MagicLinkPayload>({ email: email.trim().toLowerCase(), exp }, env);
}

export function verifyMagicLinkToken(
  token: string,
  env: NodeJS.ProcessEnv,
): MagicLinkPayload | null {
  return unpack<MagicLinkPayload>(token, env);
}

export interface SessionAuth {
  email: string;
  userId: string;
  accountEpoch?: string;
}

export function createSessionToken(
  email: string,
  env: NodeJS.ProcessEnv,
  auth?: SessionAuth,
): string | null {
  const normalized = email.trim().toLowerCase();
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const userId = auth?.userId ?? legacyUserIdFromEmail(normalized);
  const payload: SessionPayload = { email: normalized, userId, exp };
  if (auth?.accountEpoch) {
    payload.accountEpoch = auth.accountEpoch;
  }
  return pack(payload, env);
}

export function verifySessionToken(
  token: string,
  env: NodeJS.ProcessEnv,
): SessionPayload | null {
  return unpack<SessionPayload>(token, env);
}

export function parseSessionCookie(
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): SessionPayload | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  const match = raw
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const value = decodeURIComponent(match.slice(SESSION_COOKIE.length + 1));
  return verifySessionToken(value, env);
}

/**
 * Pure check: cookie payload vs live user row. Exported for unit tests.
 */
export function sessionMatchesUserRow(
  payload: SessionPayload,
  row: UserAuthRecord | null,
  epochColumnReady: boolean,
): boolean {
  if (!row) return false;
  if (row.id !== payload.userId) return false;
  if (row.email !== payload.email.trim().toLowerCase()) return false;
  if (epochColumnReady && row.accountEpoch) {
    if (payload.accountEpoch && payload.accountEpoch !== row.accountEpoch) {
      return false;
    }
  }
  return true;
}

export async function validateSessionPayload(
  payload: SessionPayload | null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SessionPayload | null> {
  if (!payload) return null;
  if (!hasPostgres(env)) {
    const expectedId = legacyUserIdFromEmail(payload.email);
    if (payload.userId !== expectedId && !payload.userId.startsWith("usr_")) {
      return null;
    }
    return payload;
  }

  const row = await getUserAuthById(payload.userId, env);
  const epochReady = await usersAccountEpochColumnReady(env);
  if (!sessionMatchesUserRow(payload, row, epochReady)) {
    return null;
  }
  return payload;
}

/** Parse and verify the session cookie against the database when Postgres is configured. */
export async function resolveSessionCookie(
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SessionPayload | null> {
  return validateSessionPayload(parseSessionCookie(req, env), env);
}

export function setSessionCookie(
  res: VercelResponse,
  auth: SessionAuth,
  env: NodeJS.ProcessEnv,
): boolean {
  const token = createSessionToken(auth.email, env, auth);
  if (!token) return false;
  const secure = env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`,
  );
  return true;
}

export function clearSessionCookie(res: VercelResponse): void {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}