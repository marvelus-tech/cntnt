import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveSessionCookie } from "../../_lib/authSession.js";
import {
  hasDropboxConfig,
  setOAuthStateCookie,
  signOAuthState,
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
    res.status(501).json({
      configured: false,
      hint: "Set DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REDIRECT_URI",
    });
    return;
  }

  const session = await resolveSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required to connect Dropbox" });
    return;
  }

  const nonce = crypto.randomUUID();
  const sig = signOAuthState(nonce, process.env);
  if (!sig) {
    res.status(501).json({ error: "AUTH_SESSION_SECRET required for OAuth state" });
    return;
  }

  setOAuthStateCookie(res, `${nonce}.${sig}`);
  const redirectUri = encodeURIComponent(process.env.DROPBOX_REDIRECT_URI!);
  const clientId = process.env.DROPBOX_APP_KEY!;
  const url =
    `https://www.dropbox.com/oauth2/authorize?client_id=${clientId}` +
    `&redirect_uri=${redirectUri}&response_type=code&token_access_type=offline`;
  res.redirect(302, url);
}