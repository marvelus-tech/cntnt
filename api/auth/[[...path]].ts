import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authPathSegments,
  handleApiKeys,
  handleAuthCallback,
  handleAccountRoute,
  handleMagicLink,
  handleSession,
} from "../_lib/authRoutes.js";
import {
  billingPathSegments,
  handleBillingCatchAll,
} from "../_lib/billingRoutes.js";

/**
 * Auth lambda (Hobby cap): one path segment after /api/auth/ on Vercel — see vercel.json
 * billing rewrites (/api/billing/balance|checkout → /api/auth/billing-*).
 * Stripe webhooks use `api/billing/webhook.ts` (raw body; not this catch-all).
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const billingSegs = billingPathSegments(req.query, req.url);
  if (billingSegs.length > 0) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    try {
      await handleBillingCatchAll(req, res, billingSegs);
    } catch (error) {
      console.error("billing handler failed", error);
      res.status(500).json({ error: "Billing request failed" });
    }
    return;
  }

  const segments = authPathSegments(req.query, req.url);
  const head = segments[0] ?? "";

  switch (head) {
    case "magic-link":
      await handleMagicLink(req, res);
      return;
    case "callback":
      await handleAuthCallback(req, res);
      return;
    case "session":
      await handleSession(req, res);
      return;
    case "keys":
      await handleApiKeys(req, res, segments);
      return;
    case "account":
      await handleAccountRoute(req, res, segments);
      return;
    case "billing-balance":
    case "billing-checkout": {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      const billingSub = head.slice("billing-".length);
      try {
        await handleBillingCatchAll(req, res, [billingSub]);
      } catch (error) {
        console.error("billing handler failed", error);
        res.status(500).json({ error: "Billing request failed" });
      }
      return;
    }
    default:
      res.status(404).json({ error: "Not found" });
  }
}