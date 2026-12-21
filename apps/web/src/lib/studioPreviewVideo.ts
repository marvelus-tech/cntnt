import type { EditRecipe } from "@cntnt/edit-recipe";
import { isVideoSource } from "./studioSourceFiles";

function primaryHouseClipFile(recipe: EditRecipe): string | undefined {
  const clips = recipe.houseProject?.sources.clips ?? [];
  if (clips.length === 0) return undefined;
  const preferred = clips.find((c) => c.kind === "screen") ?? clips[0]!;
  return preferred.file;
}

export function houseClipBasename(housePath: string): string {
  const tail = housePath.replace(/^.*\//, "");
  const clipPrefix = /^clip_\d+_(.+)$/i.exec(tail);
  if (clipPrefix?.[1]) return clipPrefix[1];
  const hookPrefix = /^hook_(.+)$/i.exec(tail);
  if (hookPrefix?.[1]) return hookPrefix[1];
  return tail;
}

export function fileMatchesHouseClip(file: File, housePath: string): boolean {
  if (file.name === houseClipBasename(housePath)) return true;
  const tail = housePath.replace(/^.*\//, "");
  return tail.endsWith(file.name) || tail.includes(file.name);
}

/** HTTPS from recipe, else blob upload map, else first local video file name match. */
/** HEVC / .mov HTTPS sources need server preview-proxy for Studio playback. */
export function studioClipNeedsPreviewProxy(input: {
  recipe?: EditRecipe;
  httpsSource?: string;
  candidateUrl?: string;
}): boolean {
  if (!input.httpsSource) return false;
  const clips = input.recipe?.houseProject?.sources.clips ?? [];
  if (!clips.length) {
    return (
      input.httpsSource.toLowerCase().includes(".mov") ||
      (input.candidateUrl?.toLowerCase().includes(".mov") ?? false)
    );
  }
  const preferred = clips.find((c) => c.kind === "screen") ?? clips[0]!;
  const codec = preferred.mediaProbe?.codec?.toLowerCase();
  const housePath = preferred.file ?? "";
  return (
    codec?.includes("hevc") === true ||
    codec?.includes("h265") === true ||
    housePath.toLowerCase().endsWith(".mov") ||
    input.httpsSource.toLowerCase().includes(".mov") ||
    (input.candidateUrl?.toLowerCase().includes(".mov") ?? false)
  );
}

export function resolveStudioPreviewVideoUrl(input: {
  recipe?: EditRecipe;
  mediaFiles: File[];
  blobUrlsByFileName?: Record<string, string>;
}): string | undefined {
  const fromRecipe = input.recipe?.videoSource?.url;
  if (fromRecipe?.startsWith("https://")) return fromRecipe;

  const housePath = input.recipe ? primaryHouseClipFile(input.recipe) : undefined;

  if (housePath && input.blobUrlsByFileName) {
    for (const [name, url] of Object.entries(input.blobUrlsByFileName)) {
      const file = input.mediaFiles.find((f) => f.name === name);
      if (file && fileMatchesHouseClip(file, housePath) && url.startsWith("https://")) {
        return url;
      }
    }
  }

  if (housePath) {
    const match = input.mediaFiles.find(
      (f) => isVideoSource(f) && fileMatchesHouseClip(f, housePath),
    );
    if (match && input.blobUrlsByFileName?.[match.name]?.startsWith("https://")) {
      return input.blobUrlsByFileName[match.name];
    }
  }

  const firstVideo = input.mediaFiles.find(isVideoSource);
  if (firstVideo && input.blobUrlsByFileName?.[firstVideo.name]?.startsWith("https://")) {
    return input.blobUrlsByFileName[firstVideo.name];
  }

  return fromRecipe;
}

/** Local object URLs for Remotion (blob:); caller must revoke prior urls. */
export function resolveStudioPreviewObjectUrl(input: {
  recipe?: EditRecipe;
  mediaFiles: File[];
}): File | undefined {
  const housePath = input.recipe ? primaryHouseClipFile(input.recipe) : undefined;

  if (housePath) {
    const match = input.mediaFiles.find(
      (f) => isVideoSource(f) && fileMatchesHouseClip(f, housePath),
    );
    if (match) return match;
  }

  return input.mediaFiles.find(isVideoSource);
}