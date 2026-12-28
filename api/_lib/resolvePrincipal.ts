import type { VercelRequest } from "@vercel/node";
import {
  resolveSessionCookie,
  type SessionPayload,
} from "./authSession.js";
import {
  isApiKeyBearerSecret,
  resolveApiKeyBearer,
  type ApiKeyUser,
} from "./apiKeys.js";
import { hasPostgres } from "./postgres.js";
import { userMayUseProduct } from "./accountRegistry.js";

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

export function principalAccountEpoch(p: Principal): string | undefined {
  if (isApiKeyPrincipal(p)) return p.accountEpoch;
  return p.accountEpoch;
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
  const session = await resolveSessionCookie(req, env);
  if (session) {
    if (hasPostgres(env) && !(await userMayUseProduct(session.userId, env))) {
      return null;
    }
    return session;
  }

  const token = bearerToken(req);
  if (!token || !isApiKeyBearerSecret(token)) return null;
  const apiUser = await resolveApiKeyBearer(token, env);
  if (apiUser && hasPostgres(env) && !(await userMayUseProduct(apiUser.userId, env))) {
    return null;
  }
  return apiUser;
}