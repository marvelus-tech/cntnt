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

async function studioUploadPrefix(): Promise<string> {
  if (cachedPrefix) return cachedPrefix;
  const res = await fetch("/api/media/studio/upload", {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      data.error ??
        "Media upload is unavailable. Sign in and try again, or use a smaller clip.",
    );
  }
  const data = (await res.json()) as { prefix: string };
  cachedPrefix = data.prefix;
  return data.prefix;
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