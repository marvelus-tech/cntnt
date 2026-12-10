import { createHmac, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";

export const SESSION_COOKIE = "cntnt_session";
const SESSION_DAYS = 30;
const MAGIC_LINK_MINUTES = 20;

export interface SessionPayload {
  email: string;
  userId: string;
  exp: number;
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

export function userIdFromEmail(email: string): string {
  return createHmac("sha256", "cntnt-user")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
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

export function createSessionToken(
  email: string,
  env: NodeJS.ProcessEnv,
): string | null {
  const normalized = email.trim().toLowerCase();
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  return pack<SessionPayload>(
    { email: normalized, userId: userIdFromEmail(normalized), exp },
    env,
  );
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

export function setSessionCookie(
  res: VercelResponse,
  email: string,
  env: NodeJS.ProcessEnv,
): boolean {
  const token = createSessionToken(email, env);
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