import type { EditRecipe } from "@cntnt/edit-recipe";
import { useEffect, useMemo, useState } from "react";
import { fetchStudioPreviewProxy } from "../lib/api/previewProxyClient";
import {
  houseClipBasename,
  resolveStudioPreviewObjectUrl,
  resolveStudioPreviewVideoUrl,
  studioClipNeedsPreviewProxy,
} from "../lib/studioPreviewVideo";
import { probeStudioPreviewVideoUrl } from "../lib/studioPreviewVideoProbe";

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
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;

    async function resolvePlayableUrl() {
      if (!candidateUrl) {
        setPreviewVideoUrl(undefined);
        return;
      }

      const crossOrigin =
        candidateUrl.startsWith("https://") ? ("anonymous" as const) : undefined;

      const httpsSource =
        httpsUrl ??
        (candidateUrl.startsWith("https://") ? candidateUrl : undefined);

      const needsProxy = studioClipNeedsPreviewProxy({
        recipe: input.recipe,
        httpsSource,
        candidateUrl,
      });

      if (needsProxy && httpsSource) {
        const housePath =
          input.recipe?.houseProject?.sources.clips?.[0]?.file ?? "clip.mov";
        const proxy = await fetchStudioPreviewProxy({
          inputUrl: httpsSource,
          filename: houseClipBasename(housePath),
          maxSec: Math.min(60, (input.recipe?.durationSec ?? 12) + 8),
        });
        if (proxy && !cancelled) {
          setPreviewVideoUrl(proxy);
          return;
        }
      }

      if (needsProxy && candidateUrl.startsWith("https://")) {
        if (objectUrl && objectUrl !== candidateUrl) {
          if (await probeStudioPreviewVideoUrl(objectUrl)) {
            if (!cancelled) setPreviewVideoUrl(objectUrl);
            return;
          }
        }
        if (!cancelled) setPreviewVideoUrl(candidateUrl);
        return;
      }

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