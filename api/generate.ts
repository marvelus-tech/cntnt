import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * POST orchestrated generate (server-side Grok + Postgres/pgvector).
 * TODO: wire @cntnt/pipeline + xAI SDK; persist runs in Vercel Postgres.
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  res.status(501).json({
    stub: true,
    error: "Server generate not implemented",
    hint: "Use SPA client stub or implement in pipeline-core milestone",
  });
}