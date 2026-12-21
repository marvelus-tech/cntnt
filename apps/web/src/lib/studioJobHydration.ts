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