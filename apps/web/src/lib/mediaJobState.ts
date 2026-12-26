export type MediaJobStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "succeeded"
  | "failed";

export interface MediaJob {
  id: string;
  status: MediaJobStatus;
  createdAt?: string;
  outputMp4Url?: string;
  downloadReady?: boolean;
  error?: string;
}

/** True when the job has a finished render the user can download. */
export function isExportDownloadReady(job: MediaJob | null | undefined): boolean {
  if (!job?.outputMp4Url) return false;
  if (job.status === "failed") return false;
  if (job.status === "queued" || job.status === "rendering") return false;
  if (job.downloadReady !== true) return false;
  return true;
}

/**
 * Merges poll/API updates without letting in-flight stale responses drop a
 * succeeded export (output URL + terminal status).
 */
export function mergeMediaJobs(
  prev: MediaJob | null,
  incoming: MediaJob,
): MediaJob {
  if (!prev) return incoming;

  const prevReady = isExportDownloadReady(prev);
  const incomingReady = isExportDownloadReady(incoming);

  if (prevReady && !incomingReady) {
    const staleInFlight =
      incoming.status === "draft" ||
      incoming.status === "queued" ||
      incoming.status === "rendering" ||
      (incoming.status === "succeeded" && !incoming.outputMp4Url);

    if (staleInFlight) {
      return {
        ...incoming,
        status: prev.status,
        outputMp4Url: prev.outputMp4Url,
        downloadReady: true,
        error: prev.status === "succeeded" ? undefined : incoming.error,
      };
    }
  }

  return {
    ...prev,
    ...incoming,
    outputMp4Url: incoming.outputMp4Url ?? prev.outputMp4Url,
    downloadReady:
      prevReady && incoming.downloadReady !== true
        ? true
        : (incoming.downloadReady ?? prev.downloadReady),
  };
}