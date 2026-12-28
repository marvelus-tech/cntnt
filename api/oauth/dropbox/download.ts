import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resolveSessionCookie } from "../../_lib/authSession.js";
import {
  dropboxUserKey,
  getDropboxToken,
  hasDropboxConfig,
} from "../../_lib/dropboxOAuth.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!hasDropboxConfig(process.env)) {
    res.status(501).json({ error: "Dropbox not configured" });
    return;
  }

  const session = await resolveSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  const path =
    typeof req.body === "object" && req.body && "path" in req.body
      ? String((req.body as { path?: string }).path ?? "")
      : "";
  if (!path) {
    res.status(400).json({ error: "path required" });
    return;
  }

  const token = await getDropboxToken(dropboxUserKey(session.userId), process.env);
  if (!token) {
    res.status(401).json({ error: "Dropbox not connected" });
    return;
  }

  const dlRes = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Dropbox-API-Arg": JSON.stringify({ path }),
    },
  });
  if (!dlRes.ok) {
    res.status(502).json({ error: "Download failed" });
    return;
  }

  const text = await dlRes.text();
  const name = path.split("/").pop() ?? "dropbox.txt";
  res.status(200).json({ name, text, mime: "text/plain" });
}