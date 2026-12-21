import { upload } from "@vercel/blob/client";
import { isAudioSource, isImageSource, isVideoSource } from "../studioSourceFiles";

export type StudioUploadProgress = (info: {
  fileName: string;
  loaded: number;
  total: number;
  percentage: number;
}) => void;

let cachedPrefix: string | null = null;
let cachedAuthenticated: boolean | null = null;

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
  cachedAuthenticated = null;
}

export async function isStudioBlobUploadAvailable(): Promise<boolean> {
  if (cachedAuthenticated !== null && cachedPrefix) return cachedAuthenticated;
  try {
    const sessionRes = await fetch("/api/auth/session", {
      credentials: "include",
    });
    if (!sessionRes.ok) {
      cachedAuthenticated = false;
      return false;
    }
    const session = (await sessionRes.json()) as { authenticated?: boolean };
    if (!session.authenticated) {
      cachedAuthenticated = false;
      return false;
    }
    cachedAuthenticated = true;
    await studioUploadPrefix();
    return true;
  } catch {
    cachedAuthenticated = false;
    return false;
  }
}

async function studioUploadPrefix(): Promise<string> {
  if (cachedPrefix) return cachedPrefix;

  let lastError: (Error & { status?: number }) | null = null;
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
        const err = new Error(message) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      const data = (await res.json()) as { prefix: string };
      cachedPrefix = data.prefix;
      cachedAuthenticated = true;
      return data.prefix;
    } catch (e) {
      lastError =
        e instanceof Error
          ? (e as Error & { status?: number })
          : new Error("Upload unavailable");
      if (attempt < PREFIX_MAX_ATTEMPTS - 1) continue;
    }
  }
  cachedPrefix = null;
  throw lastError ?? new Error("Media upload is unavailable. Try again.");
}

export function shouldBlobUploadMedia(file: File, signedIn: boolean): boolean {
  if (!signedIn) return false;
  return isAudioSource(file) || isVideoSource(file) || isImageSource(file);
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
          const total = evt.total > 0 ? evt.total : file.size;
          const loaded = Math.min(Math.max(0, evt.loaded), total);
          const percentage =
            total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
          onProgress({
            fileName: file.name,
            loaded,
            total,
            percentage,
          });
        }
      : undefined,
  });

  onProgress?.({
    fileName: file.name,
    loaded: file.size,
    total: file.size,
    percentage: 100,
  });

  return { blobUrl: result.url, contentLength: file.size };
}