import type { VercelRequest, VercelResponse } from "@vercel/node";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  exportDownloadFilename,
  isJobDownloadable,
} from "../../../_lib/mediaJobDownload.js";
import { getMediaJob } from "../../../_lib/mediaJobs.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const { id } = req.query;
  if (typeof id !== "string") {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const job = await getMediaJob(id, process.env, { consistent: true });
  if (!isJobDownloadable(job)) {
    res.status(404).json({ error: "Export not ready" });
    return;
  }

  const upstream = await fetch(job.outputMp4Url);
  if (!upstream.ok || !upstream.body) {
    res.status(502).json({ error: "Could not read export file" });
    return;
  }

  const filename = exportDownloadFilename(id);
  res.status(200);
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`,
  );
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) {
    res.setHeader("Content-Length", contentLength);
  }

  const nodeStream = Readable.fromWeb(
    upstream.body as Parameters<typeof Readable.fromWeb>[0],
  );
  await pipeline(nodeStream, res);
}