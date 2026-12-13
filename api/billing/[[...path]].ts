import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  billingPathSegments,
  handleBillingCatchAll,
} from "../_lib/billingRoutes.js";

/**
 * Billing catch-all: checkout, balance (webhook is a dedicated route for raw body).
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const segments = billingPathSegments(req.query, req.url);
  try {
    await handleBillingCatchAll(req, res, segments);
  } catch (error) {
    console.error("billing handler failed", error);
    res.status(500).json({ error: "Billing request failed" });
  }
}