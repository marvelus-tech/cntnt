import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  clearSessionCookie,
  parseSessionCookie,
} from "../_lib/authSession.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method === "GET") {
    const session = parseSessionCookie(req, process.env);
    if (!session) {
      res.status(200).json({ authenticated: false });
      return;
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