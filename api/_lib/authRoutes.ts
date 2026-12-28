import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  clearSessionCookie,
  createMagicLinkToken,
  parseSessionCookie,
  setSessionCookie,
  userIdFromEmail,
  verifyMagicLinkToken,
} from "./authSession.js";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from "./apiKeys.js";
import { sendMagicLinkViaResend } from "./magicLinkEmail.js";
import { hasPostgres } from "./postgres.js";
import { upsertUser } from "./users.js";
import { parseJsonBody } from "./requestBody.js";
import { safeReturnPath } from "./safeReturnPath.js";
import {
  AccountDeletionFailedError,
  accountDeletionConfirmed,
  deleteAccountForUser,
  parseAccountDeletionBody,
  stripeSubscriptionCanceler,
} from "./accountDeletion.js";
import {
  isDeletionInProgress,
  userMayUseProduct,
  userRowExists,
} from "./accountRegistry.js";
import { accountDeletionSchemaReady } from "./postgresSchema.js";
import Stripe from "stripe";

const AUTH_API_PREFIX = "/api/auth";

/** Parse /api/auth/* segments when Vercel does not populate `query.path`. */
export function authPathSegmentsFromUrl(url: string): string[] {
  try {
    const pathname = new URL(url, "http://n").pathname.replace(/\/+$/, "");
    if (pathname === AUTH_API_PREFIX) return [];
    if (!pathname.startsWith(`${AUTH_API_PREFIX}/`)) return [];
    return pathname
      .slice(AUTH_API_PREFIX.length + 1)
      .split("/")
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function authPathSegments(
  query: VercelRequest["query"],
  requestUrl?: string,
): string[] {
  const raw = query.path;
  let fromQuery: string[] = [];
  if (raw != null) {
    if (typeof raw === "string") fromQuery = raw ? [raw] : [];
    else fromQuery = raw.filter(Boolean);
  }
  if (fromQuery.length > 0) return fromQuery;
  if (requestUrl) return authPathSegmentsFromUrl(requestUrl);
  return [];
}

export async function handleMagicLink(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method === "GET") {
    res.status(200).json({
      ok: true,
      stub: true,
      message:
        "Magic-link sender not configured. POST JSON { email } after setting AUTH_* env vars. See DEPLOY.md.",
    });
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const body = await parseJsonBody<{ email?: string; returnTo?: string }>(req);
  const email = body && "email" in body ? String(body.email ?? "") : "";
  const returnTo = safeReturnPath(
    body && "returnTo" in body ? String(body.returnTo ?? "") : null,
  );

  if (!email || !email.includes("@")) {
    res.status(400).json({ error: "Valid email required" });
    return;
  }

  const appUrl = (process.env.APP_URL ?? "http://localhost:5173").replace(
    /\/$/,
    "",
  );
  const signed = process.env.AUTH_SESSION_SECRET
    ? createMagicLinkToken(email, process.env)
    : null;
  const token =
    signed ??
    `stub_${Buffer.from(email).toString("base64url").slice(0, 24)}`;
  const callbackParams = new URLSearchParams({
    token,
  });
  if (returnTo) callbackParams.set("next", returnTo);
  const link = `${appUrl}/api/auth/callback?${callbackParams.toString()}`;

  const isProd = process.env.NODE_ENV === "production";
  const emailApiKey = process.env.AUTH_EMAIL_API_KEY?.trim() ?? "";
  const emailFrom = process.env.AUTH_EMAIL_FROM?.trim() ?? "";

  if (isProd && (!emailApiKey || !emailFrom)) {
    res.status(501).json({
      error: "We could not send email right now. Try again later.",
    });
    return;
  }

  if (emailApiKey && emailFrom) {
    const sent = await sendMagicLinkViaResend({
      to: email.trim().toLowerCase(),
      link,
      from: emailFrom,
      apiKey: emailApiKey,
    });
    if (!sent.ok) {
      const sandboxFrom = /@resend\.dev/i.test(emailFrom);
      console.error("[magic-link] Resend send failed", {
        status: sent.status,
        message: sent.message,
        fromDomain: emailFrom.includes("@")
          ? emailFrom.replace(/^[^<]*<([^>]+)>$/, "$1").split("@")[1]
          : undefined,
        likelySandboxFrom: sandboxFrom,
      });
      res.status(502).json({ error: "Could not send sign-in email" });
      return;
    }
    if (isProd) {
      res.status(200).json({ ok: true });
      return;
    }
    res.status(200).json({
      ok: true,
      stub: true,
      message: "Magic link sent (dev preview below)",
      previewLink: link,
    });
    return;
  }

  res.status(200).json({
    ok: true,
    stub: true,
    message: "Magic link generated (not emailed in dev scaffold)",
    previewLink: link,
  });
}

export async function handleAuthCallback(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (!token) {
    res.status(400).json({ error: "Missing token" });
    return;
  }

  const sessionSecret = process.env.AUTH_SESSION_SECRET;
  if (!sessionSecret) {
    res.status(501).json({
      stub: true,
      error: "AUTH_SESSION_SECRET not set",
      hint: "Configure session signing per DEPLOY.md",
    });
    return;
  }

  const payload = verifyMagicLinkToken(token, process.env);
  if (!payload) {
    res.status(400).json({ error: "Invalid or expired link" });
    return;
  }

  const userId = userIdFromEmail(payload.email);
  await upsertUser(userId, payload.email, process.env);

  if (!setSessionCookie(res, payload.email, process.env)) {
    res.status(500).json({ error: "Could not create session" });
    return;
  }

  const appUrl = (process.env.APP_URL ?? "http://localhost:5173").replace(
    /\/$/,
    "",
  );
  const wantsJson =
    typeof req.query.json === "string" && req.query.json === "1";
  if (wantsJson) {
    res.status(200).json({ ok: true, email: payload.email });
    return;
  }

  const nextPath =
    safeReturnPath(
      typeof req.query.next === "string" ? req.query.next : null,
    ) ?? "/generate";
  res.redirect(302, `${appUrl}${nextPath}`);
}

export async function handleSession(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method === "GET") {
    const session = parseSessionCookie(req, process.env);
    if (!session) {
      res.status(200).json({ authenticated: false });
      return;
    }
    if (hasPostgres(process.env)) {
      const exists = await userRowExists(session.userId, process.env);
      if (!exists) {
        clearSessionCookie(res);
        res.status(200).json({ authenticated: false });
        return;
      }
      const deletionInProgress = await isDeletionInProgress(
        session.userId,
        process.env,
      );
      if (deletionInProgress) {
        res.status(200).json({
          authenticated: true,
          email: session.email,
          userId: session.userId,
          deletionInProgress: true,
        });
        return;
      }
      if (!(await userMayUseProduct(session.userId, process.env))) {
        clearSessionCookie(res);
        res.status(200).json({ authenticated: false });
        return;
      }
    }
    res.status(200).json({
      authenticated: true,
      email: session.email,
      userId: session.userId,
    });
    return;
  }

  if (req.method === "DELETE") {
    clearSessionCookie(res);
    res.status(200).json({ ok: true });
    return;
  }

  res.setHeader("Allow", "GET, DELETE");
  res.status(405).json({ error: "Method not allowed" });
}

function stripeClientForAccountDelete(
  env: NodeJS.ProcessEnv,
): Stripe | null {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" });
}

export async function handleAccountDelete(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const session = parseSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  if (!hasPostgres(process.env)) {
    res.status(503).json({
      error: "Account deletion requires database configuration",
    });
    return;
  }

  if (!(await accountDeletionSchemaReady(process.env))) {
    res.status(503).json({
      error:
        "Account deletion is not available until migrations 007–009 have been applied (npm run db:migrate).",
      retryable: false,
      phase: "migration",
    });
    return;
  }

  const body = parseAccountDeletionBody(await parseJsonBody(req));
  if (!body) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  if (!accountDeletionConfirmed(session, body)) {
    res.status(400).json({
      error:
        "Confirmation failed. Enter your account email and the exact phrase DELETE MY ACCOUNT.",
    });
    return;
  }

  const stripe = stripeClientForAccountDelete(process.env);
  const stripeCanceler =
    stripe ? stripeSubscriptionCanceler(stripe) : null;

  try {
    const outcome = await deleteAccountForUser(
      session.userId,
      session.email,
      process.env,
      { stripe: stripeCanceler },
    );
    clearSessionCookie(res);
    res.status(200).json({
      ok: true,
      deleted: true,
      subscriptionCancelled: outcome.subscriptionCancelled,
      legacyUnverifiedJobIds: outcome.legacyUnverifiedJobIds,
    });
  } catch (err) {
    console.error("account deletion failed", err);
    if (err instanceof AccountDeletionFailedError) {
      res.status(503).json({
        error: err.message,
        retryable: err.retryable,
        phase: err.phase,
        details: err.details,
      });
      return;
    }
    res.status(500).json({
      error: "Could not delete account. Try again or contact support.",
      retryable: true,
    });
  }
}

export async function handleAccountRoute(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<void> {
  const action = segments[1] ?? "";
  if (action === "delete") {
    await handleAccountDelete(req, res);
    return;
  }
  res.status(404).json({ error: "Not found" });
}

export async function handleApiKeys(
  req: VercelRequest,
  res: VercelResponse,
  segments: string[],
): Promise<void> {
  const session = parseSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  if (!hasPostgres(process.env)) {
    res.status(503).json({
      error: "API keys require POSTGRES_URL",
      hint: "Connect Neon (Vercel Storage) and run scripts/postgres/001_agent_api.sql",
    });
    return;
  }

  const keyId = segments[1];

  if (!keyId && req.method === "GET") {
    const keys = await listApiKeys(session.userId, process.env);
    res.status(200).json({ keys });
    return;
  }

  if (!keyId && req.method === "POST") {
    const createBody = await parseJsonBody<{ name?: string }>(req);
    const name =
      createBody && "name" in createBody
        ? String(createBody.name ?? "")
        : "default";
    await upsertUser(session.userId, session.email, process.env);
    const created = await createApiKey(session.userId, name, process.env);
    if (!created) {
      res.status(500).json({ error: "Could not create key" });
      return;
    }
    res.status(201).json({
      id: created.id,
      secret: created.secret,
      keyPrefix: created.keyPrefix,
      message: "Copy the secret now; it is shown only once.",
    });
    return;
  }

  if (keyId && req.method === "DELETE") {
    const revoked = await revokeApiKey(session.userId, keyId, process.env);
    if (!revoked) {
      res.status(404).json({ error: "Key not found" });
      return;
    }
    res.status(200).json({ ok: true });
    return;
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  res.status(405).json({ error: "Method not allowed" });
}