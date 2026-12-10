import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  setSessionCookie,
  verifyMagicLinkToken,
} from "../_lib/authSession.js";

/**
 * GET ?token=… — exchange magic token for HttpOnly session cookie.
 */
export default async function handler(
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

  res.redirect(302, `${appUrl}/generate`);
}