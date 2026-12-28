import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveSessionCookie } from "../../_lib/authSession.js";
import {
  dropboxUserKey,
  hasDropboxConfig,
  readOAuthStateCookie,
  storeDropboxToken,
  verifyOAuthState,
} from "../../_lib/dropboxOAuth.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!hasDropboxConfig(process.env)) {
    res.status(501).json({ error: "Dropbox not configured" });
    return;
  }

  const session = await resolveSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code) {
    res.status(400).json({ error: "Missing code" });
    return;
  }

  const stateCookie = readOAuthStateCookie(req);
  const [nonce, sig] = stateCookie?.split(".") ?? [];
  if (!nonce || !sig || !verifyOAuthState(nonce, sig, process.env)) {
    res.status(400).json({ error: "Invalid OAuth state" });
    return;
  }

  const body = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    client_id: process.env.DROPBOX_APP_KEY!,
    client_secret: process.env.DROPBOX_APP_SECRET!,
    redirect_uri: process.env.DROPBOX_REDIRECT_URI!,
  });

  const tokenRes = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenJson.access_token) {
    res.status(502).json({ error: "Dropbox token exchange failed" });
    return;
  }

  await storeDropboxToken(
    dropboxUserKey(session.userId),
    tokenJson.access_token,
    process.env,
  );

  const appUrl = (process.env.APP_URL ?? "http://localhost:5173").replace(
    /\/$/,
    "",
  );
  res.redirect(302, `${appUrl}/generate?dropbox=connected`);
}