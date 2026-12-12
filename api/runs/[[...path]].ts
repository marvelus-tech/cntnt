import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseSessionCookie } from "../_lib/authSession.js";
import { getRun, listRuns } from "../_lib/runHistory.js";
import {
  isRunsListSegments,
  runIdFromSegments,
  runsPathSegments,
} from "../_lib/runRoutes.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  try {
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

    const segments = runsPathSegments(req.query, req.url);
    const runId = runIdFromSegments(segments);
    if (isRunsListSegments(segments) || !runId) {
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
  } catch (error) {
    console.error("GET /api/runs failed", error);
    res.status(500).json({ error: "Could not load your work" });
  }
}