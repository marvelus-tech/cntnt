import type { EditRecipe } from "@cntnt/edit-recipe";
import type { GenerateResult } from "@cntnt/pipeline";
import { isExportDownloadReady, type MediaJob } from "./mediaJobState";

/** Deep-link reload: stay in results while a jobId is present. */
export function shouldEnterResultsForJobId(jobId: string | null | undefined): boolean {
  return Boolean(jobId?.trim());
}

/** True when the export dock should show for a resumed job (not the empty drafting form). */
export function shouldShowExportDockForResumedJob(job: MediaJob | null): boolean {
  if (!job) return true;
  return (
    isExportDownloadReady(job) ||
    job.status === "queued" ||
    job.status === "rendering" ||
    job.status === "draft" ||
    job.status === "failed" ||
    job.status === "succeeded"
  );
}

/** True while a deep-linked jobId is still being fetched or merged into Studio state. */
export function isExportJobRestoreActive(
  jobId: string | null | undefined,
  opts: {
    resumePending: boolean;
    job: MediaJob | null;
    loadError: string | null;
    hasRecipeInUi: boolean;
  },
): boolean {
  if (!shouldEnterResultsForJobId(jobId)) return false;
  if (opts.loadError) return false;
  if (opts.resumePending) return true;
  const id = jobId!.trim();
  if (!opts.job || opts.job.id !== id) return true;
  if (opts.hasRecipeInUi || isExportDownloadReady(opts.job)) return false;
  if (
    opts.job.status === "succeeded" &&
    opts.job.outputMp4Url?.trim()
  ) {
    return false;
  }
  return opts.job.status !== "failed";
}

export function generateResultFromExportJob(
  jobId: string,
  recipe: EditRecipe,
): GenerateResult {
  const runId = `export_${jobId}`;
  return {
    runId,
    model: "studio-export",
    outputs: [],
    retrievalIds: [],
    stub: false,
    recipe,
  };
}