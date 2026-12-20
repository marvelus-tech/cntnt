import type { StudioUploadProgress } from "./studioBlobUpload";

export type StudioUploadPhase = "upload" | "processing";

export type StudioUploadUiUpdate = {
  phase: StudioUploadPhase;
  percent: number;
  statusLine: string;
  loaded: number;
  total: number;
};

export const STUDIO_BLOB_UPLOAD_CONCURRENCY = 3;

export function studioFileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

/** Combined upload % across parallel blob uploads (upload phase only). */
export function reportAggregateBlobUploadProgress(
  blobFiles: File[],
  loadedByKey: Map<string, number>,
  onUploadProgress?: StudioUploadProgress,
): void {
  if (!onUploadProgress || blobFiles.length === 0) return;
  const total = blobFiles.reduce((sum, file) => sum + file.size, 0);
  let loaded = 0;
  for (const file of blobFiles) {
    loaded += loadedByKey.get(studioFileKey(file)) ?? 0;
  }
  const percentage =
    total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
  onUploadProgress({
    fileName:
      blobFiles.length > 1 ? `${blobFiles.length} clips` : blobFiles[0]!.name,
    loaded,
    total,
    percentage,
  });
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);

  async function worker(): Promise<void> {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index]!, index);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}