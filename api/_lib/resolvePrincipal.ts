import type { VercelRequest } from "@vercel/node";
import {
  parseSessionCookie,
  type SessionPayload,
} from "./authSession.js";
import {
  isApiKeyBearerSecret,
  resolveApiKeyBearer,
  type ApiKeyUser,
} from "./apiKeys.js";

export type Principal = SessionPayload | ApiKeyUser;

export function isApiKeyPrincipal(p: Principal): p is ApiKeyUser {
  return "kind" in p && p.kind === "apiKey";
}

export function principalEmail(p: Principal): string {
  return p.email;
}

export function principalUserId(p: Principal): string {
  return p.userId;
}

function bearerToken(req: VercelRequest): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

/**
 * Resolve caller from HttpOnly session cookie or `Authorization: Bearer soshl_*` (or legacy `cntnt_*`).
 * API keys require POSTGRES_URL; session cookies work without Postgres.
 */
export async function resolvePrincipal(
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Principal | null> {
  const session = parseSessionCookie(req, env);
  if (session) return session;

  const token = bearerToken(req);
  if (!token || !isApiKeyBearerSecret(token)) return null;
  return resolveApiKeyBearer(token, env);
}