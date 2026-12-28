import { createHmac, timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { get, put } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";
import { hasBlobToken } from "./mediaJobs.js";

const STATE_COOKIE = "cntnt_dropbox_oauth";
const TOKEN_PREFIX = "dropbox-tokens/";

const memoryTokens = new Map<string, { accessToken: string; email?: string }>();

export function hasDropboxConfig(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.DROPBOX_APP_KEY &&
      env.DROPBOX_APP_SECRET &&
      env.DROPBOX_REDIRECT_URI,
  );
}

function stateSecret(env: NodeJS.ProcessEnv): string | undefined {
  return env.AUTH_SESSION_SECRET?.trim() || env.TOKEN_ENCRYPTION_KEY?.trim();
}

export function signOAuthState(nonce: string, env: NodeJS.ProcessEnv): string | null {
  const secret = stateSecret(env);
  if (!secret) return null;
  return createHmac("sha256", secret).update(nonce).digest("base64url");
}

export function verifyOAuthState(
  nonce: string,
  sig: string,
  env: NodeJS.ProcessEnv,
): boolean {
  const expected = signOAuthState(nonce, env);
  if (!expected) return false;
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function setOAuthStateCookie(res: VercelResponse, value: string): void {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${STATE_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
}

export function readOAuthStateCookie(req: VercelRequest): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  const match = raw
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${STATE_COOKIE}=`));
  if (!match) return null;
  return decodeURIComponent(match.slice(STATE_COOKIE.length + 1));
}

export async function storeDropboxToken(
  userKey: string,
  accessToken: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const payload = JSON.stringify({ accessToken, savedAt: new Date().toISOString() });
  if (hasBlobToken(env)) {
    await put(`${TOKEN_PREFIX}${userKey}.json`, payload, {
      access: blobAccess(env),
      contentType: "application/json",
      allowOverwrite: true,
    });
    return;
  }
  memoryTokens.set(userKey, { accessToken });
}

export async function getDropboxToken(
  userKey: string,
  env: NodeJS.ProcessEnv,
): Promise<string | null> {
  if (hasBlobToken(env)) {
    try {
      const result = await get(`${TOKEN_PREFIX}${userKey}.json`, {
        access: blobAccess(env),
      });
      if (!result?.stream) return null;
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as { accessToken?: string };
      return parsed.accessToken ?? null;
    } catch {
      return null;
    }
  }
  return memoryTokens.get(userKey)?.accessToken ?? null;
}

/** Blob key for Dropbox OAuth tokens; scoped to account id, not email. */
export function dropboxUserKey(userId: string): string {
  return createHmac("sha256", "cntnt-dropbox")
    .update(userId)
    .digest("hex")
    .slice(0, 20);
}