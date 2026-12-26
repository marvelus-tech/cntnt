import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseFeedbackBody, storeFeedback } from "./_lib/feedback.js";
import { parseJsonBody } from "./_lib/requestBody.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const body = await parseJsonBody(req);
    const input = parseFeedbackBody(body);
    if (!input) {
      res.status(400).json({ error: "Invalid feedback payload" });
      return;
    }
    const result = await storeFeedback(input, req);
    res.status(200).json({ ok: true, id: result.id, stored: result.stored });
  } catch (err) {
    console.error("POST /api/feedback failed", err);
    res.status(500).json({ error: "Could not save feedback" });
  }
}