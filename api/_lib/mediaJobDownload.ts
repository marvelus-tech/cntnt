import type { MediaJob } from "./mediaJobs.js";
import { isTrustedStudioBlobUrl } from "./studioMediaBlob.js";

const EXPORT_HEAD_RETRIES = 4;
const EXPORT_HEAD_RETRY_MS = 350;

export function exportDownloadFilename(jobId: string): string {
  return `r33l-${jobId}.mp4`;
}

export function isJobDownloadable(
  job: MediaJob | undefined,
): job is MediaJob & { outputMp4Url: string } {
  if (!job?.outputMp4Url) return false;
  if (job.status === "failed") return false;
  if (job.status === "queued" || job.status === "rendering") return false;
  if (job.downloadReady === false) return false;
  return isTrustedStudioBlobUrl(job.outputMp4Url);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** HEAD the exported MP4 blob; Blob/CDN can lag a few hundred ms after upload. */
export async function assertExportArtifactReachable(
  outputMp4Url: string,
): Promise<void> {
  if (!isTrustedStudioBlobUrl(outputMp4Url)) {
    throw new Error("Export URL is not a trusted blob location");
  }
  let lastStatus = 0;
  for (let attempt = 0; attempt < EXPORT_HEAD_RETRIES; attempt += 1) {
    if (attempt > 0) {
      await sleep(EXPORT_HEAD_RETRY_MS * attempt);
    }
    const headRes = await fetch(outputMp4Url, { method: "HEAD" });
    lastStatus = headRes.status;
    if (headRes.ok) {
      const len = headRes.headers.get("content-length");
      if (len && Number(len) > 1024) return;
      if (!len) return;
    }
  }
  throw new Error(
    `Export artifact not reachable yet (last status ${lastStatus || "unknown"})`,
  );
}