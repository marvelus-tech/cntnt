import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleStripeWebhook } from "../_lib/billingRoutes.js";

/** Disable JSON body parsing so Stripe signature verification uses the raw payload. */
export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    await handleStripeWebhook(req, res);
  } catch (error) {
    console.error("billing webhook failed", error);
    res.status(500).json({ error: "Webhook failed" });
  }
}