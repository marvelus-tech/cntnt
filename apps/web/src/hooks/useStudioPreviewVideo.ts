import type { EditRecipe } from "@cntnt/edit-recipe";
import { useEffect, useMemo, useState } from "react";
import { fetchStudioPreviewProxy } from "../lib/api/previewProxyClient";
import {
  houseClipBasename,
  resolveStudioPreviewObjectUrl,
  resolveStudioPreviewVideoUrl,
} from "../lib/studioPreviewVideo";
import { probeStudioPreviewVideoUrl } from "../lib/studioPreviewVideoProbe";

function primaryClipCodec(recipe?: EditRecipe): string | undefined {
  const clips = recipe?.houseProject?.sources.clips ?? [];
  if (!clips.length) return undefined;
  const preferred = clips.find((c) => c.kind === "screen") ?? clips[0];
  return preferred?.mediaProbe?.codec?.toLowerCase();
}

export function useStudioPreviewVideo(input: {
  recipe?: EditRecipe;
  mediaFiles: File[];
  blobUrlsByFileName?: Record<string, string>;
}) {
  const httpsUrl = useMemo(
    () =>
      resolveStudioPreviewVideoUrl({
        recipe: input.recipe,
        mediaFiles: input.mediaFiles,
        blobUrlsByFileName: input.blobUrlsByFileName,
      }),
    [input.blobUrlsByFileName, input.mediaFiles, input.recipe],
  );

  const localFile = useMemo(
    () =>
      httpsUrl ?
        undefined
      : resolveStudioPreviewObjectUrl({
          recipe: input.recipe,
          mediaFiles: input.mediaFiles,
        }),
    [httpsUrl, input.mediaFiles, input.recipe],
  );

  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (httpsUrl || !localFile) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(localFile);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [httpsUrl, localFile]);

  const candidateUrl = httpsUrl ?? objectUrl ?? undefined;
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | undefined>(
    candidateUrl,
  );

  useEffect(() => {
    let cancelled = false;

    async function resolvePlayableUrl() {
      if (!candidateUrl) {
        setPreviewVideoUrl(undefined);
        return;
      }

      const crossOrigin =
        candidateUrl.startsWith("https://") ? ("anonymous" as const) : undefined;

      if (await probeStudioPreviewVideoUrl(candidateUrl, { crossOrigin })) {
        if (!cancelled) setPreviewVideoUrl(candidateUrl);
        return;
      }

      if (objectUrl && objectUrl !== candidateUrl) {
        if (await probeStudioPreviewVideoUrl(objectUrl)) {
          if (!cancelled) setPreviewVideoUrl(objectUrl);
          return;
        }
      }

      const httpsSource =
        httpsUrl ??
        (candidateUrl.startsWith("https://") ? candidateUrl : undefined);
      const codec = primaryClipCodec(input.recipe);
      const needsProxy =
        Boolean(httpsSource) &&
        (codec?.includes("hevc") ||
          codec?.includes("h265") ||
          candidateUrl.toLowerCase().includes(".mov"));

      if (needsProxy && httpsSource) {
        const housePath =
          input.recipe?.houseProject?.sources.clips?.[0]?.file ?? "clip.mov";
        const proxy = await fetchStudioPreviewProxy({
          inputUrl: httpsSource,
          filename: houseClipBasename(housePath),
          maxSec: Math.min(60, (input.recipe?.durationSec ?? 12) + 8),
        });
        if (proxy && !cancelled) {
          if (await probeStudioPreviewVideoUrl(proxy, { crossOrigin: "anonymous" })) {
            setPreviewVideoUrl(proxy);
            return;
          }
        }
      }

      if (!cancelled) setPreviewVideoUrl(candidateUrl);
    }

    void resolvePlayableUrl();

    return () => {
      cancelled = true;
    };
  }, [candidateUrl, httpsUrl, input.recipe, objectUrl]);

  return {
    previewVideoUrl,
    hasVideoSource: Boolean(previewVideoUrl || input.recipe?.videoSource),
  };
}