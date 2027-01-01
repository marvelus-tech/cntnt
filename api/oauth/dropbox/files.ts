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
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!hasDropboxConfig(process.env)) {
    res.status(200).json({ configured: false, files: [] });
    return;
  }

  const session = await resolveSessionCookie(req, process.env);
  if (!session) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  const token = await getDropboxToken(dropboxUserKey(session.userId), process.env);
  if (!token) {
    res.status(200).json({ connected: false, files: [] });
    return;
  }

  const listRes = await fetch("https://api.dropboxapi.com/2/files/list_folder", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ path: "", recursive: true, limit: 80 }),
  });
  const listJson = (await listRes.json()) as {
    entries?: Array<{
      [".tag"]: string;
      name: string;
      path_display?: string;
    }>;
  };
  if (!listRes.ok) {
    res.status(502).json({ error: "Could not list Dropbox files" });
    return;
  }

  const files = (listJson.entries ?? [])
    .filter((e) => e[".tag"] === "file")
    .filter((e) => /\.(txt|md)$/i.test(e.name))
    .map((e) => ({ name: e.name, path: e.path_display ?? e.name }));

  res.status(200).json({ connected: true, files });
}