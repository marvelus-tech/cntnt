import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getMediaJob } from "../../_lib/mediaJobs.js";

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

  const consistent =
    req.query.consistent === "1" || req.query.consistent === "true";
  const job = await getMediaJob(id, process.env, { consistent });
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  res.status(200).json({ job });
}