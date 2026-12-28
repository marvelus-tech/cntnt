import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ensureLedgerMarker } from "../../../_lib/credits.js";
import { EXPORT_MAX_SECONDS, exportDurationSeconds } from "../../../_lib/reels.js";
import {
  ensureMediaRenderAffordable,
  planMediaRenderBilling,
  refundMediaRenderBilling,
  rejectMediaRenderWithoutPostgres,
  resolveMediaRenderPrincipal,
  spendMediaRenderBilling,
  type MediaRenderSpendContext,
} from "../../../_lib/mediaRenderBilling.js";
import {
  appendStudioExport,
  isHouseStudioExportRecipe,
  studioExportLabelPreview,
} from "../../../_lib/mediaJobHistory.js";
import { recordMarginJobReexport } from "../../../_lib/marginMediaRender.js";
import {
  getMediaJob,
  hasModalCredentials,
  updateMediaJob,
} from "../../../_lib/mediaJobs.js";
import { mergeRenderIntoManifest } from "@cntnt/pipeline";
import { triggerModalRender } from "../../../_lib/modalClient.js";
import {
  EXPORT_UNAVAILABLE_FALLBACK,
  sanitizeUserFacingError,
} from "../../../_lib/userFacingErrors.js";
import { uploadMp4FromBase64 } from "../../../_lib/uploadMp4Blob.js";
import { assertExportArtifactReachable } from "../../../_lib/mediaJobDownload.js";
import {
  type Principal,
  principalAccountEpoch,
} from "../../../_lib/resolvePrincipal.js";
import { userMayPersistMedia } from "../../../_lib/accountRegistry.js";
import { registerMediaJobOwner } from "../../../_lib/mediaJobOwners.js";
import { deleteBlobRefStrict } from "../../../_lib/userBlobPurge.js";

async function refundBilledRender(
  principal: Principal,
  billing: MediaRenderSpendContext,
  reason: string,
): Promise<void> {
  try {
    await refundMediaRenderBilling(
      principal,
      { ...billing, reason },
      process.env,
    );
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

  const principalEpoch = principalAccountEpoch(principal);
  if (!job.ownerUserId) {
    await updateMediaJob(
      id,
      {
        ownerUserId: principal.userId,
        ownerAccountEpoch: principalEpoch,
      },
      process.env,
    );
    await registerMediaJobOwner(id, principal.userId, process.env);
    job.ownerUserId = principal.userId;
    job.ownerAccountEpoch = principalEpoch;
  } else if (job.ownerUserId !== principal.userId) {
    res.status(403).json({ error: "This job belongs to another account." });
    return;
  } else if (
    job.ownerAccountEpoch &&
    principalEpoch &&
    job.ownerAccountEpoch !== principalEpoch
  ) {
    res.status(403).json({
      error: "This job belongs to a previous account on this device. Sign in again.",
    });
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

  const resolvedDurationSec = exportDurationSeconds(recipeForRender);
  if (
    recipeForRender.houseProject?.phrases?.length &&
    recipeForRender.durationSec !== resolvedDurationSec
  ) {
    recipeForRender = {
      ...recipeForRender,
      durationSec: resolvedDurationSec,
    };
    await updateMediaJob(id, { recipe: recipeForRender }, process.env);
  }

  const durationSec = exportDurationSeconds(recipeForRender);
  if (durationSec > EXPORT_MAX_SECONDS) {
    res.status(400).json({
      error: `Reel length ${durationSec.toFixed(1)}s exceeds the ${EXPORT_MAX_SECONDS}s export limit.`,
    });
    return;
  }

  const billingPlan = await planMediaRenderBilling(
    principal,
    recipeForRender,
    renderSections,
    id,
    process.env,
  );

  if (billingPlan.watermarked) {
    recipeForRender = {
      ...recipeForRender,
      exportWatermarked: true,
    };
  }

  const modalRecipe =
    renderSections?.length && job.outputMp4Url
      ? {
          ...recipeForRender,
          partialRenderBaseUrl: job.outputMp4Url,
        }
      : recipeForRender;

  if (!(await ensureMediaRenderAffordable(principal, billingPlan, res))) return;

  const jobForBilling = (await getMediaJob(id, process.env)) ?? job;
  const billingSnapshot: MediaRenderSpendContext = {
    jobId: id,
    jobUpdatedAt: jobForBilling.updatedAt,
    renderSections,
    plan: billingPlan,
  };
  if (
    !(await spendMediaRenderBilling(principal, res, billingSnapshot, process.env))
  ) {
    return;
  }

  await updateMediaJob(
    id,
    {
      status: "queued",
      recipe: recipeForRender,
    },
    process.env,
  );

  if (!hasModalCredentials(process.env)) {
    await refundBilledRender(
      principal,
      billingSnapshot,
      "modal_credentials_missing",
    );
    const failed = await updateMediaJob(
      id,
      {
        status: "failed",
        error: EXPORT_UNAVAILABLE_FALLBACK,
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
    let outputMp4Url = triggered.outputMp4Url;
    if (triggered.ok && !outputMp4Url && triggered.outputMp4Base64) {
      try {
        outputMp4Url = await uploadMp4FromBase64(
          `media-outputs/${id}.mp4`,
          triggered.outputMp4Base64,
          process.env,
        );
      } catch (e) {
        await refundBilledRender(
          principal,
          billingSnapshot,
          "modal_output_blob_upload_failed",
        );
        const message =
          e instanceof Error
            ? e.message
            : "Export finished but output upload failed";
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
    }

    if (triggered.ok && outputMp4Url) {
      try {
        await assertExportArtifactReachable(outputMp4Url);
      } catch (e) {
        await refundBilledRender(
          principal,
          billingSnapshot,
          "export_artifact_not_reachable",
        );
        const message =
          e instanceof Error
            ? e.message
            : "Export finished but the file is not ready to download yet";
        const failed = await updateMediaJob(
          id,
          {
            status: "failed",
            error: message,
            outputMp4Url,
            downloadReady: false,
            modalCallId: triggered.modalCallId,
          },
          process.env,
        );
        res.status(503).json({ error: message, job: failed });
        return;
      }
      if (!(await userMayPersistMedia(principal.userId, process.env))) {
        await refundBilledRender(
          principal,
          billingSnapshot,
          "account_no_longer_active",
        );
        if (outputMp4Url) {
          try {
            await deleteBlobRefStrict(outputMp4Url, process.env);
            await deleteBlobRefStrict(`media-outputs/${id}.mp4`, process.env);
          } catch (cleanupErr) {
            console.error("late render output cleanup failed", cleanupErr);
          }
        }
        res.status(409).json({
          error: "This account is no longer active. Export was not saved.",
        });
        return;
      }
      await ensureLedgerMarker(
        {
          userId: principal.userId,
          idempotencyKey: billingPlan.inputIdempotencyKey,
          metadata: {
            jobId: id,
            inputHash: billingPlan.inputHash,
            watermarked: billingPlan.watermarked,
            marker: "render_input_hash",
          },
        },
        process.env,
      );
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
          outputMp4Url,
          downloadReady: true,
          modalCallId: triggered.modalCallId,
          error: undefined,
          recipe: recipeWithManifest,
        },
        process.env,
      );
      await recordMarginJobReexport(principal, id, recipeForRender, process.env);
      if (
        done &&
        outputMp4Url &&
        isHouseStudioExportRecipe(recipeWithManifest)
      ) {
        await appendStudioExport(
          principal.userId,
          {
            jobId: id,
            createdAt: done.updatedAt ?? done.createdAt,
            labelPreview: studioExportLabelPreview(recipeWithManifest),
            outputMp4Url,
          },
          process.env,
        );
      }
      res.status(200).json({
        job: done,
        billing: {
          reels: billingPlan.reels,
          watermarked: billingPlan.watermarked,
          mode: billingPlan.mode,
        },
      });
      return;
    }
    if (!triggered.ok) {
      await refundBilledRender(
        principal,
        billingSnapshot,
        "modal_render_failed",
      );
      const message = sanitizeUserFacingError(
        triggered.hint,
        EXPORT_UNAVAILABLE_FALLBACK,
      );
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
      await refundBilledRender(
        principal,
        billingSnapshot,
        "modal_render_missing_output",
      );
      const message = sanitizeUserFacingError(
        triggered.hint,
        "Export finished but the file is not ready yet. Try again in a moment.",
      );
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
    await refundBilledRender(principal, billingSnapshot, "modal_render_exception");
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