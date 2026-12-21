import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  houseClipBasename,
  studioClipNeedsPreviewProxy,
} from "./studioPreviewVideo";
import { probeStudioPreviewVideoUrl } from "./studioPreviewVideoProbe";

export type PreviewProxyFetch = (input: {
  inputUrl: string;
  filename: string;
  maxSec: number;
}) => Promise<string | undefined>;

/** Picks a browser-playable preview URL (proxy-first for .mov / HEVC after prepare). */
export async function resolveStudioPreviewPlaybackUrl(input: {
  candidateUrl?: string;
  httpsSource?: string;
  objectUrl?: string | null;
  recipe?: EditRecipe;
  fetchPreviewProxy: PreviewProxyFetch;
}): Promise<string | undefined> {
  const { candidateUrl, httpsSource, objectUrl, recipe, fetchPreviewProxy } =
    input;
  if (!candidateUrl) return undefined;

  const crossOrigin =
    candidateUrl.startsWith("https://") ? ("anonymous" as const) : undefined;

  if (
    studioClipNeedsPreviewProxy({
      recipe,
      httpsSource,
      candidateUrl,
    }) &&
    httpsSource
  ) {
    const housePath =
      recipe?.houseProject?.sources.clips?.[0]?.file ??
      recipe?.houseProject?.sources.voice?.find((v) =>
        /\.(mov|mp4|webm|m4v)$/i.test(v.file),
      )?.file ??
      "clip.mov";
    const proxy = await fetchPreviewProxy({
      inputUrl: httpsSource,
      filename: houseClipBasename(housePath),
      maxSec: Math.min(60, (recipe?.durationSec ?? 12) + 8),
    });
    if (proxy) {
      if (await probeStudioPreviewVideoUrl(proxy, { crossOrigin: "anonymous" })) {
        return proxy;
      }
    }
  }

  if (await probeStudioPreviewVideoUrl(candidateUrl, { crossOrigin })) {
    return candidateUrl;
  }

  if (objectUrl && objectUrl !== candidateUrl) {
    if (await probeStudioPreviewVideoUrl(objectUrl)) {
      return objectUrl;
    }
  }

  return candidateUrl;
}