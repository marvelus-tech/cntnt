import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseSessionCookie } from "../_lib/authSession.js";
import { listRuns } from "../_lib/runHistory.js";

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

  const runs = await listRuns(session.userId, process.env);
  res.status(200).json({ runs });
}