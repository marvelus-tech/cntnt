import type { EditRecipe } from "@cntnt/edit-recipe";
import { useEffect, useMemo, useState } from "react";
import { fetchStudioPreviewProxy } from "../lib/api/previewProxyClient";
import { resolveStudioPreviewPlaybackUrl } from "../lib/studioPreviewPlayback";
import {
  resolveStudioPreviewHttpsSource,
  resolveStudioPreviewObjectUrl,
} from "../lib/studioPreviewVideo";

export function useStudioPreviewVideo(input: {
  recipe?: EditRecipe;
  mediaFiles: File[];
  blobUrlsByFileName?: Record<string, string>;
}) {
  const httpsUrl = useMemo(
    () =>
      resolveStudioPreviewHttpsSource({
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
        if (!cancelled) setPreviewVideoUrl(undefined);
        return;
      }
      const url = await resolveStudioPreviewPlaybackUrl({
        candidateUrl,
        httpsSource:
          httpsUrl ??
          (candidateUrl.startsWith("https://") ? candidateUrl : undefined),
        objectUrl,
        recipe: input.recipe,
        fetchPreviewProxy: fetchStudioPreviewProxy,
      });
      if (!cancelled) setPreviewVideoUrl(url);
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