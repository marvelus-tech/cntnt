import { MAX_STUDIO_INLINE_BYTES } from "@cntnt/pipeline";
import { upload } from "@vercel/blob/client";
import { isAudioSource, isVideoSource } from "../studioSourceFiles";

export type StudioUploadProgress = (info: {
  fileName: string;
  loaded: number;
  total: number;
  percentage: number;
}) => void;

let cachedPrefix: string | null = null;

const PREFIX_MAX_ATTEMPTS = 3;
const PREFIX_BACKOFF_MS = [0, 600, 1400];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/** Clears cached upload prefix (tests and after hard failures). */
export function resetStudioUploadPrefixCache(): void {
  cachedPrefix = null;
}

async function studioUploadPrefix(): Promise<string> {
  if (cachedPrefix) return cachedPrefix;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < PREFIX_MAX_ATTEMPTS; attempt += 1) {
    const delay = PREFIX_BACKOFF_MS[attempt] ?? 1400;
    if (delay > 0) await sleep(delay);
    try {
      const res = await fetch("/api/media/studio/upload", {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        const message =
          data.error ??
          (res.status === 401
            ? "Sign in to upload large clips, or use a shorter voice note."
            : "Media upload is unavailable right now. Try again in a moment.");
        throw new Error(message);
      }
      const data = (await res.json()) as { prefix: string };
      cachedPrefix = data.prefix;
      return data.prefix;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error("Upload unavailable");
      if (attempt < PREFIX_MAX_ATTEMPTS - 1) continue;
    }
  }
  cachedPrefix = null;
  throw lastError ?? new Error("Media upload is unavailable. Try again.");
}

export function shouldBlobUploadMedia(file: File): boolean {
  // Voice always needs a blob URL so prepare can run xAI STT via url= first (#98).
  if (isAudioSource(file)) return true;
  return isVideoSource(file) && file.size > MAX_STUDIO_INLINE_BYTES;
}

export async function uploadStudioMediaToBlob(
  file: File,
  onProgress?: StudioUploadProgress,
): Promise<{ blobUrl: string; contentLength: number }> {
  onProgress?.({
    fileName: file.name,
    loaded: 0,
    total: file.size,
    percentage: 0,
  });

  const prefix = await studioUploadPrefix();
  const safeName = file.name.replace(/[^\w.\-()+ ]+/g, "_").slice(0, 180);
  const pathname = `${prefix}${Date.now()}-${safeName}`;
  const useMultipart = file.size >= 5 * 1024 * 1024;

  const result = await upload(pathname, file, {
    access: "public",
    handleUploadUrl: "/api/media/studio/upload",
    multipart: useMultipart,
    contentType: file.type || "application/octet-stream",
    onUploadProgress: onProgress
      ? (evt) => {
          onProgress({
            fileName: file.name,
            loaded: evt.loaded,
            total: evt.total,
            percentage: evt.percentage,
          });
        }
      : undefined,
  });

  // Multipart uploads often stall at 99% until complete; signal done for the UI.
  onProgress?.({
    fileName: file.name,
    loaded: file.size,
    total: file.size,
    percentage: 100,
  });

  return { blobUrl: result.url, contentLength: file.size };
}