import type { EditRecipe } from "@cntnt/edit-recipe";
import { useEffect, useMemo, useState } from "react";
import {
  resolveStudioPreviewObjectUrl,
  resolveStudioPreviewVideoUrl,
} from "../lib/studioPreviewVideo";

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
      httpsUrl
        ? undefined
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

  const previewVideoUrl = httpsUrl ?? objectUrl ?? undefined;

  return { previewVideoUrl, hasVideoSource: Boolean(previewVideoUrl || input.recipe?.videoSource) };
}