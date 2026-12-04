import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * GET ?token=… — exchange magic token for session.
 * TODO: verify signed token, set HttpOnly session cookie, redirect to APP_URL.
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

  // TODO: validate token, create session, Set-Cookie, redirect
  res.status(200).json({
    stub: true,
    message: "Token received; session exchange not implemented",
    tokenPrefix: token.slice(0, 8),
  });
}