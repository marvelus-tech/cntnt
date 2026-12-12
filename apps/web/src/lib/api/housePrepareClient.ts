import type { EditRecipe } from "@cntnt/edit-recipe";
import type { CutListRow } from "@cntnt/pipeline";
import { isAudioSource, isImageSource, isVideoSource } from "../studioSourceFiles";

export interface HousePrepareResponse {
  houseProject: EditRecipe["houseProject"];
  cutList: CutListRow[];
  recipe: EditRecipe;
  stubPipeline?: boolean;
  error?: string;
}

export async function prepareHouseReelViaApi(
  files: File[],
  options: {
    runId?: string;
    recipe?: EditRecipe;
    brief?: string;
    brand?: { name: string; handle: string };
  } = {},
): Promise<HousePrepareResponse> {
  const media = files.filter(
    (f) => isVideoSource(f) || isAudioSource(f) || isImageSource(f),
  );
  if (media.length === 0) {
    throw new Error("Upload video, audio, or stills to analyze the reel");
  }

  const assets = media.map((file) => ({
    name: file.name,
    mime: file.type || "application/octet-stream",
  }));

  const res = await fetch("/api/media/house/prepare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      assets,
      runId: options.runId,
      recipe: options.recipe,
      vocabularyHint: options.brief,
      brand: options.brand ?? { name: "Soshl", handle: "@soshl" },
    }),
  });

  const data = (await res.json()) as HousePrepareResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? "Reel analysis failed. Try again.");
  }
  return data;
}