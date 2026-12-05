import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  getMediaJob,
  hasModalCredentials,
  updateMediaJob,
} from "../../../_lib/mediaJobs.js";
import {
  mockRenderComplete,
  triggerModalRender,
} from "../../../_lib/modalClient.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const { id } = req.query;
  if (typeof id !== "string") {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const job = getMediaJob(id);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  updateMediaJob(id, { status: "queued" });

  if (!hasModalCredentials(process.env)) {
    const mock = await mockRenderComplete(id);
    const done = updateMediaJob(id, {
      status: "succeeded",
      outputMp4Url: mock.outputMp4Url,
    });
    res.status(501).json({
      stub: true,
      localMock: true,
      job: done,
      hint: "Modal credentials missing; returned mock MP4 URL for local/dev",
    });
    return;
  }

  try {
    updateMediaJob(id, { status: "rendering" });
    const triggered = await triggerModalRender(
      id,
      JSON.stringify(job.recipe),
      process.env,
    );
    if (!triggered.ok) {
      const mock = await mockRenderComplete(id);
      const done = updateMediaJob(id, {
        status: "succeeded",
        outputMp4Url: mock.outputMp4Url,
        modalCallId: undefined,
        error: triggered.hint,
      });
      res.status(501).json({
        stub: true,
        job: done,
        hint: triggered.hint,
      });
      return;
    }

    const pending = updateMediaJob(id, {
      status: "rendering",
      modalCallId: triggered.modalCallId,
    });
    res.status(202).json({ job: pending });
  } catch (e) {
    updateMediaJob(id, {
      status: "failed",
      error: e instanceof Error ? e.message : "Render failed",
    });
    res.status(500).json({ error: "Render trigger failed" });
  }
}