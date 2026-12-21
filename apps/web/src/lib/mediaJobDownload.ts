/** Same-origin download route (Content-Disposition attachment). */
export function mediaJobDownloadUrl(jobId: string): string {
  return `/api/media/jobs/${encodeURIComponent(jobId)}/download`;
}