import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createMagicLinkToken } from "../_lib/authSession.js";

/**
 * POST { "email": "you@example.com" } — send magic link.
 * GET — health/stub message for manual checks.
 *
 * TODO: integrate Resend, Postmark, or AgentMail; sign JWT; rate limit.
 */
export default async function handler(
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

  const email =
    typeof req.body === "object" && req.body && "email" in req.body
      ? String((req.body as { email?: string }).email ?? "")
      : "";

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
  const link = `${appUrl}/api/auth/callback?token=${encodeURIComponent(token)}`;

  // TODO: send `link` via email provider using AUTH_EMAIL_FROM + provider API key
  if (process.env.NODE_ENV === "production" && !process.env.AUTH_EMAIL_API_KEY) {
    res.status(501).json({
      error: "Email provider not configured",
      hint: "Set AUTH_EMAIL_API_KEY and AUTH_EMAIL_FROM",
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