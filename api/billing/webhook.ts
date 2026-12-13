import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleStripeWebhook } from "../_lib/billingRoutes.js";

/**
 * Dedicated Stripe webhook lambda (not the auth catch-all).
 * Vercel does not reliably apply `bodyParser: false` on optional catch-all routes
 * after api bundle stubs; this static entry keeps the raw body for signature verification.
 */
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
  await handleStripeWebhook(req, res);
}