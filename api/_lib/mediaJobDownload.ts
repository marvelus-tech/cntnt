import type { MediaJob } from "./mediaJobs.js";
import { isTrustedStudioBlobUrl } from "./studioMediaBlob.js";

export function exportDownloadFilename(jobId: string): string {
  return `r33l-${jobId}.mp4`;
}

export function isJobDownloadable(
  job: MediaJob | undefined,
): job is MediaJob & { outputMp4Url: string } {
  if (!job?.outputMp4Url) return false;
  if (job.status === "failed") return false;
  if (job.status === "queued" || job.status === "rendering") return false;
  return isTrustedStudioBlobUrl(job.outputMp4Url);
}