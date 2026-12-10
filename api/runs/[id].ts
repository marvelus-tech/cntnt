import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseSessionCookie } from "../_lib/authSession.js";
import { getRun } from "../_lib/runHistory.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const session = parseSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  const { id } = req.query;
  if (typeof id !== "string") {
    res.status(400).json({ error: "Invalid run id" });
    return;
  }

  const run = await getRun(session.userId, id, process.env);
  if (!run) {
    res.status(404).json({ error: "Run not found" });
    return;
  }

  res.status(200).json({ run });
}