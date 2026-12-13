import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authPathSegments,
  handleApiKeys,
  handleAuthCallback,
  handleMagicLink,
  handleSession,
} from "../_lib/authRoutes.js";
import { handleBillingCatchAll } from "../_lib/billingRoutes.js";

/** Raw body for Stripe webhook (same lambda as auth; Hobby 12-function cap). */
export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Auth optional catch-all (Vercel: `[...path]` matches only one segment; billing and
 * DELETE /api/auth/keys/:id need two). magic-link, session, keys, billing — see vercel.json.
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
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
    case "billing":
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      try {
        await handleBillingCatchAll(req, res, segments.slice(1));
      } catch (error) {
        console.error("billing handler failed", error);
        res.status(500).json({ error: "Billing request failed" });
      }
      return;
    default:
      res.status(404).json({ error: "Not found" });
  }
}