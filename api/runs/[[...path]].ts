import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseSessionCookie } from "../_lib/authSession.js";
import { getRun, listRuns } from "../_lib/runHistory.js";

function runIdFromQuery(
  query: VercelRequest["query"],
): string | undefined {
  const raw = query.path;
  if (raw == null || (Array.isArray(raw) && raw.length === 0)) {
    return undefined;
  }
  if (typeof raw === "string") return raw;
  return raw[0];
}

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

  const runId = runIdFromQuery(req.query);
  if (!runId) {
    const runs = await listRuns(session.userId, process.env);
    res.status(200).json({ runs });
    return;
  }

  const run = await getRun(session.userId, runId, process.env);
  if (!run) {
    res.status(404).json({ error: "Run not found" });
    return;
  }

  res.status(200).json({ run });
}