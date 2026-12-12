import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authPathSegments,
  handleApiKeys,
  handleAuthCallback,
  handleMagicLink,
  handleSession,
} from "../_lib/authRoutes.js";

/**
 * Auth catch-all: magic-link, callback, session, api keys (Hobby function budget).
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const segments = authPathSegments(req.query);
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
    case "":
      res.status(200).json({
        ok: true,
        routes: ["magic-link", "callback", "session", "keys"],
      });
      return;
    default:
      res.status(404).json({ error: "Not found" });
  }
}