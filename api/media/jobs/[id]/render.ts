import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  ensureMediaRenderAffordable,
  rejectMediaRenderWithoutPostgres,
  resolveMediaRenderPrincipal,
  spendMediaRenderCredits,
} from "../../../_lib/mediaRenderBilling.js";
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

  const principal = await resolveMediaRenderPrincipal(req, res);
  if (!principal) return;
  if (rejectMediaRenderWithoutPostgres(res)) return;

  const job = await getMediaJob(id, process.env);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  const body = (req.body ?? {}) as {
    renderSections?: Array<"hook" | "body" | "end">;
    exportTier?: "master" | "chat" | "small";
  };
  const renderSections = body.renderSections;
  const exportTier =
    body.exportTier ??
    job.exportTier ??
    job.recipe.houseExportTier ??
    job.recipe.houseProject?.exportProfile?.tier;
  let recipeForRender = job.recipe;
  const recipePatch: Partial<typeof job.recipe> = {};
  if (renderSections?.length) {
    recipePatch.renderSections = renderSections;
  }
  if (exportTier) {
    recipePatch.houseExportTier = exportTier;
    if (job.recipe.houseProject) {
      recipePatch.houseProject = {
        ...job.recipe.houseProject,
        exportProfile: { tier: exportTier },
      };
    }
  }
  if (Object.keys(recipePatch).length > 0) {
    recipeForRender = { ...job.recipe, ...recipePatch };
    await updateMediaJob(
      id,
      {
        renderSections: renderSections ?? job.renderSections,
        exportTier,
        recipe: recipeForRender,
      },
      process.env,
    );
  }

  const modalRecipe =
    renderSections?.length && job.outputMp4Url
      ? {
          ...recipeForRender,
          partialRenderBaseUrl: job.outputMp4Url,
        }
      : recipeForRender;

  if (!(await ensureMediaRenderAffordable(principal, res))) return;

  const jobForBilling = (await getMediaJob(id, process.env)) ?? job;
  if (
    !(await spendMediaRenderCredits(
      principal,
      res,
      {
        jobId: id,
        jobUpdatedAt: jobForBilling.updatedAt,
        renderSections,
      },
      process.env,
    ))
  ) {
    return;
  }

  await updateMediaJob(id, { status: "queued" }, process.env);

  if (!hasModalCredentials(process.env)) {
    const mock = await mockRenderComplete(id);
    const done = await updateMediaJob(
      id,
      {
        status: "succeeded",
        outputMp4Url: mock.outputMp4Url,
      },
      process.env,
    );
    res.status(501).json({
      stub: true,
      localMock: true,
      job: done,
      hint: "Modal credentials missing; returned mock MP4 URL for local/dev",
    });
    return;
  }

  try {
    await updateMediaJob(id, { status: "rendering" }, process.env);
    const triggered = await triggerModalRender(
      id,
      JSON.stringify(modalRecipe),
      process.env,
    );
    if (triggered.ok && triggered.outputMp4Url) {
      const done = await updateMediaJob(
        id,
        {
          status: "succeeded",
          outputMp4Url: triggered.outputMp4Url,
          modalCallId: triggered.modalCallId,
          error: undefined,
        },
        process.env,
      );
      res.status(200).json({ job: done });
      return;
    }
    if (!triggered.ok) {
      const mock = await mockRenderComplete(id);
      const done = await updateMediaJob(
        id,
        {
          status: "succeeded",
          outputMp4Url: mock.outputMp4Url,
          modalCallId: undefined,
          error: triggered.hint,
        },
        process.env,
      );
      res.status(501).json({
        stub: true,
        job: done,
        hint: triggered.hint,
      });
      return;
    }

    if (triggered.hint && triggered.status === "succeeded") {
      const mock = await mockRenderComplete(id);
      const done = await updateMediaJob(
        id,
        {
          status: "succeeded",
          outputMp4Url: mock.outputMp4Url,
          modalCallId: triggered.modalCallId,
          error: triggered.hint,
        },
        process.env,
      );
      res.status(501).json({
        stub: true,
        job: done,
        hint: triggered.hint,
      });
      return;
    }

    const pending = await updateMediaJob(
      id,
      {
        status: "rendering",
        modalCallId: triggered.modalCallId,
      },
      process.env,
    );
    res.status(202).json({ job: pending, hint: triggered.hint });
  } catch (e) {
    await updateMediaJob(
      id,
      {
        status: "failed",
        error: e instanceof Error ? e.message : "Render failed",
      },
      process.env,
    );
    res.status(500).json({ error: "Render trigger failed" });
  }
}