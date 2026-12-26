import type { StudioDraftMeta } from "./studioDraft";

/** True when Resume can restore meaningful Studio state (not an empty shell). */
export function isStudioDraftRestorable(
  meta: StudioDraftMeta,
  persistedFiles: File[],
): boolean {
  if (meta.brief.trim()) return true;
  if (persistedFiles.length > 0) return true;
  if (meta.result?.recipe) return true;
  if (meta.result?.outputs?.length) return true;
  const previewKeys = Object.keys(meta.previewBlobUrlsByFileName ?? {});
  if (previewKeys.length > 0) return true;
  if (
    meta.fileNames.length > 0 &&
    meta.notPersistedFileNames.length < meta.fileNames.length
  ) {
    return true;
  }
  return false;
}