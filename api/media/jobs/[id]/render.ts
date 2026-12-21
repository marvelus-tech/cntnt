import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  ensureMediaRenderAffordable,
  refundMediaRenderCredits,
  rejectMediaRenderWithoutPostgres,
  resolveMediaRenderPrincipal,
  spendMediaRenderCredits,
} from "../../../_lib/mediaRenderBilling.js";
import {
  finalizeMarginRenderSpend,
  planMarginRenderSpend,
  releaseFreeWatermarkedReservation,
  type MarginRenderSpendPlan,
} from "../../../_lib/marginMediaRender.js";
import {
  getMediaJob,
  hasModalCredentials,
  updateMediaJob,
} from "../../../_lib/mediaJobs.js";
import { mergeRenderIntoManifest } from "@cntnt/pipeline";
import { triggerModalRender } from "../../../_lib/modalClient.js";
import type { Principal } from "../../../_lib/resolvePrincipal.js";

async function refundBilledRender(
  principal: Principal,
  billing: {
    jobId: string;
    jobUpdatedAt: string;
    renderSections?: Array<"hook" | "body" | "end">;
  },
  reason: string,
): Promise<void> {
  try {
    await refundMediaRenderCredits(principal, { ...billing, reason }, process.env);
  } catch (e) {
    console.error(
      JSON.stringify({
        event: "cntnt_media_render_refund_failed",
        jobId: billing.jobId,
        reason,
        error: e instanceof Error ? e.message : "refund failed",
      }),
    );
  }
}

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

  const jobForBilling = (await getMediaJob(id, process.env)) ?? job;
  let marginPlan: MarginRenderSpendPlan = await planMarginRenderSpend(
    principal,
    { jobId: id, recipe: recipeForRender, renderSections },
    process.env,
  );

  if (marginPlan.exportWatermarked) {
    recipeForRender = { ...recipeForRender, exportWatermarked: true };
    await updateMediaJob(id, { recipe: recipeForRender }, process.env);
  }

  if (!marginPlan.skipCreditSpend && !(await ensureMediaRenderAffordable(principal, res))) {
    if (marginPlan.reservedFreeWatermarked) {
      await releaseFreeWatermarkedReservation(principal, id, process.env);
    }
    return;
  }

  const billingSnapshot = {
    jobId: id,
    jobUpdatedAt: jobForBilling.updatedAt,
    renderSections,
  };
  if (
    !marginPlan.skipCreditSpend &&
    !(await spendMediaRenderCredits(
      principal,
      res,
      billingSnapshot,
      process.env,
    ))
  ) {
    if (marginPlan.reservedFreeWatermarked) {
      await releaseFreeWatermarkedReservation(principal, id, process.env);
    }
    return;
  }

  await updateMediaJob(id, { status: "queued" }, process.env);

  if (!hasModalCredentials(process.env)) {
    if (!marginPlan.skipCreditSpend) {
      await refundBilledRender(
        principal,
        billingSnapshot,
        "modal_credentials_missing",
      );
    } else if (marginPlan.reservedFreeWatermarked) {
      await releaseFreeWatermarkedReservation(principal, id, process.env);
    }
    const failed = await updateMediaJob(
      id,
      {
        status: "failed",
        error:
          "Export is not configured on this deployment (Modal credentials missing).",
      },
      process.env,
    );
    res.status(503).json({
      error: failed.error,
      job: failed,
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
      const pipelineRunManifest = mergeRenderIntoManifest(
        jobForBilling.recipe.pipelineRunManifest,
        {
          renderStatus: "succeeded",
          exportQa: triggered.qaGates,
          toolVersions: triggered.plan?.ffmpegVersion
            ? { modalFfmpeg: String(triggered.plan.ffmpegVersion) }
            : undefined,
        },
      );
      const recipeWithManifest = {
        ...jobForBilling.recipe,
        pipelineRunManifest,
      };
      const done = await updateMediaJob(
        id,
        {
          status: "succeeded",
          outputMp4Url: triggered.outputMp4Url,
          modalCallId: triggered.modalCallId,
          error: undefined,
          recipe: recipeWithManifest,
        },
        process.env,
      );
      await finalizeMarginRenderSpend(
        principal,
        marginPlan,
        { jobId: id },
        process.env,
      );
      res.status(200).json({ job: done });
      return;
    }
    if (!triggered.ok) {
      if (!marginPlan.skipCreditSpend) {
        await refundBilledRender(
          principal,
          billingSnapshot,
          "modal_render_failed",
        );
      } else if (marginPlan.reservedFreeWatermarked) {
        await releaseFreeWatermarkedReservation(principal, id, process.env);
      }
      const message =
        triggered.hint ??
        "Modal render is not available on this deployment.";
      const pipelineRunManifest = mergeRenderIntoManifest(
        jobForBilling.recipe.pipelineRunManifest,
        {
          renderStatus: "failed",
          exportQa: triggered.qaGates ?? {
            pass: false,
            failures: [message],
          },
        },
      );
      const failed = await updateMediaJob(
        id,
        {
          status: "failed",
          error: message,
          modalCallId: triggered.modalCallId,
          recipe: {
            ...jobForBilling.recipe,
            pipelineRunManifest,
          },
        },
        process.env,
      );
      res.status(503).json({ error: message, job: failed });
      return;
    }

    if (triggered.hint && triggered.status === "succeeded") {
      if (!marginPlan.skipCreditSpend) {
        await refundBilledRender(
          principal,
          billingSnapshot,
          "modal_render_missing_output",
        );
      } else if (marginPlan.reservedFreeWatermarked) {
        await releaseFreeWatermarkedReservation(principal, id, process.env);
      }
      const message =
        triggered.hint ??
        "Render finished without an output URL.";
      const failed = await updateMediaJob(
        id,
        {
          status: "failed",
          error: message,
          modalCallId: triggered.modalCallId,
        },
        process.env,
      );
      res.status(503).json({ error: message, job: failed });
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
    if (!marginPlan.skipCreditSpend) {
      await refundBilledRender(principal, billingSnapshot, "modal_render_exception");
    } else if (marginPlan.reservedFreeWatermarked) {
      await releaseFreeWatermarkedReservation(principal, id, process.env);
    }
    const message = e instanceof Error ? e.message : "Render failed";
    await updateMediaJob(
      id,
      {
        status: "failed",
        error: message,
      },
      process.env,
    );
    res.status(500).json({ error: message });
  }
}