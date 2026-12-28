import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveSessionCookie } from "../_lib/authSession.js";
import { parseJsonBody } from "../_lib/requestBody.js";
import { listStudioExports } from "../_lib/mediaJobHistory.js";
import {
  deleteRun,
  getRun,
  listRuns,
  renameRun,
} from "../_lib/runHistory.js";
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
    const session = await resolveSessionCookie(req, process.env);
    if (!session) {
      res.status(401).json({ error: "Sign in required" });
      return;
    }

    const segments = runsPathSegments(req.query, req.url);
    const runId = runIdFromSegments(segments);

    if (isRunsListSegments(segments) || !runId) {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        res.status(405).json({ error: "Method not allowed" });
        return;
      }
      const [runs, studioExports] = await Promise.all([
        listRuns(session.userId, process.env),
        listStudioExports(session.userId, process.env),
      ]);
      res.status(200).json({ runs, studioExports });
      return;
    }

    if (req.method === "GET") {
      const run = await getRun(session.userId, runId, process.env);
      if (!run) {
        res.status(404).json({ error: "Run not found" });
        return;
      }
      res.status(200).json({ run });
      return;
    }

    if (req.method === "PATCH") {
      const body =
        (await parseJsonBody<{ briefPreview?: string; name?: string }>(req)) ??
        {};
      const raw =
        typeof body.briefPreview === "string"
          ? body.briefPreview
          : typeof body.name === "string"
            ? body.name
            : "";
      const updated = await renameRun(
        session.userId,
        runId,
        raw,
        process.env,
      );
      if (!updated) {
        const trimmed = raw.trim();
        if (!trimmed) {
          res.status(400).json({ error: "Name cannot be empty" });
          return;
        }
        res.status(404).json({ error: "Run not found" });
        return;
      }
      res.status(200).json({ run: updated });
      return;
    }

    if (req.method === "DELETE") {
      const removed = await deleteRun(session.userId, runId, process.env);
      if (!removed) {
        res.status(404).json({ error: "Run not found" });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }

    res.setHeader("Allow", "GET, PATCH, DELETE");
    res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("/api/runs request failed", error);
    res.status(500).json({ error: "Could not update your work" });
  }
}