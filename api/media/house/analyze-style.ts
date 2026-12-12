import type { VercelRequest, VercelResponse } from "@vercel/node";
import { analyzeStyleFlavor } from "../../../packages/pipeline/dist/reel/visionIngest.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const body = (req.body ?? {}) as {
    fileName?: string;
    mime?: string;
    base64?: string;
    houseProjectId?: string;
  };

  if (!body.fileName || !body.mime) {
    res.status(400).json({ error: "fileName and mime required" });
    return;
  }

  let bytes: Uint8Array | undefined;
  if (body.base64) {
    try {
      bytes = Uint8Array.from(Buffer.from(body.base64, "base64"));
    } catch {
      res.status(400).json({ error: "Invalid base64" });
      return;
    }
  }

  try {
    const result = await analyzeStyleFlavor(
      { fileName: body.fileName, mime: body.mime, bytes },
      { xaiApiKey: process.env.XAI_API_KEY },
    );
    res.status(200).json({
      houseProjectId: body.houseProjectId,
      styleFlavor: result.styleFlavor,
      styleFlavorSource: result.source,
      notes: result.notes,
    });
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : "Style analysis failed",
    });
  }
}