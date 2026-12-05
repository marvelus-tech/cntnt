import type { GenerateResult, StylePack } from "@cntnt/pipeline";
import { runClientPipeline } from "../runPipeline";

interface GenerateApiResponse {
  runId: string;
  caption?: GenerateResult["outputs"][0];
  recipe?: GenerateResult["recipe"];
  model: string;
  stub: boolean;
  retrievalIds: string[];
  error?: string;
}

function mapApiToResult(data: GenerateApiResponse): GenerateResult {
  if (!data.caption) {
    throw new Error("Generation failed. Check connection.");
  }
  return {
    runId: data.runId,
    model: data.model,
    outputs: [data.caption],
    retrievalIds: data.retrievalIds,
    stub: data.stub,
    recipe: data.recipe,
  };
}

/** Production path: POST /api/generate. Dev-only local fallback when API is unreachable. */
export async function generateViaApi(
  files: File[],
  briefText: string,
  stylePack: StylePack,
): Promise<GenerateResult> {
  const documents = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      text: await file.text(),
      mime: file.type || "text/plain",
    })),
  );

  const payload = {
    documents,
    brief: {
      angle: briefText || undefined,
      notes: briefText || undefined,
    },
    stylePack,
    modes: ["caption", "recipe"],
  };

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as GenerateApiResponse & { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? "Generation failed. Check connection.");
    }
    return mapApiToResult(data);
  } catch (e) {
    if (import.meta.env.DEV) {
      return runClientPipeline(files, briefText, stylePack);
    }
    throw e instanceof Error
      ? e
      : new Error("Generation failed. Check connection.");
  }
}