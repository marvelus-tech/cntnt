import { mediaJobDownloadUrl } from "./mediaJobDownload";

export async function downloadExportMp4(
  jobId: string,
  options: { retries?: number; retryMs?: number } = {},
): Promise<void> {
  const retries = options.retries ?? 4;
  const retryMs = options.retryMs ?? 400;
  const url = mediaJobDownloadUrl(jobId);
  let lastError = "Export not ready";

  for (let attempt = 0; attempt < retries; attempt += 1) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, retryMs * attempt));
    }
    try {
      const res = await fetch(url);
      if (!res.ok) {
        let message = `Download failed (${res.status})`;
        const ctype = res.headers.get("content-type") ?? "";
        if (ctype.includes("application/json")) {
          const body = (await res.json()) as { error?: string };
          if (body.error) message = body.error;
        }
        lastError = message;
        if (res.status === 404 || res.status === 503) continue;
        throw new Error(message);
      }
      const blob = await res.blob();
      if (blob.size < 1024) {
        lastError = "Export file is empty";
        continue;
      }
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = `r33l-${jobId}.mp4`;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
      return;
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Download failed";
    }
  }
  throw new Error(lastError);
}