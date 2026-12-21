import type { VercelRequest, VercelResponse } from "@vercel/node";
import { runMarginBlobCleanup } from "../_lib/marginBlobCleanup.js";
import { BLOB_RETENTION_DOC } from "../_lib/marginGuardrails.js";

function authorizeCron(req: VercelRequest, env: NodeJS.ProcessEnv): boolean {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return env.NODE_ENV !== "production";
  const header = req.headers.authorization;
  const bearer =
    header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  return bearer.length > 0 && bearer === secret;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!authorizeCron(req, process.env)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const stats = await runMarginBlobCleanup(process.env);
  res.status(200).json({
    ok: true,
    retention: BLOB_RETENTION_DOC,
    stats,
  });
}