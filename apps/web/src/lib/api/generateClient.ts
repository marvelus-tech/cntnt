import type { GenerateResult, RetrievalSnippet, StylePack } from "@cntnt/pipeline";
import { runClientPipeline } from "../runPipeline";

interface GenerateApiResponse {
  runId: string;
  caption?: GenerateResult["outputs"][0];
  recipe?: GenerateResult["recipe"];
  model: string;
  stub: boolean;
  retrievalIds: string[];
  retrievalSnippets?: RetrievalSnippet[];
  error?: string;
  code?: string;
  balance?: number;
  buyUrl?: string;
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
    retrievalSnippets: data.retrievalSnippets,
    stub: data.stub,
    recipe: data.recipe,
  };
}

async function filePayload(file: File): Promise<{
  name: string;
  mime: string;
  text?: string;
  base64?: string;
}> {
  const mime = file.type || "application/octet-stream";
  const isText =
    mime.startsWith("text/") || /\.(txt|md)$/i.test(file.name);
  if (isText) {
    return { name: file.name, mime, text: await file.text() };
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return { name: file.name, mime, base64: btoa(binary) };
}

/** Production path: POST /api/generate. Dev-only local fallback when API is unreachable. */
export async function generateViaApi(
  files: File[],
  briefText: string,
  stylePack: StylePack,
): Promise<GenerateResult> {
  const documents = await Promise.all(files.map(filePayload));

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
      credentials: "include",
    });
    const data = (await res.json()) as GenerateApiResponse;
    if (!res.ok) {
      if (res.status === 402 && data.code === "insufficient_credits") {
        const bal =
          typeof data.balance === "number" ? ` You have ${data.balance} credits.` : "";
        const where =
          data.buyUrl ? ` Open ${data.buyUrl} to buy a pack.` : " Open Settings → Billing to top up.";
        throw new Error(`Not enough credits for a studio run.${bal}${where}`);
      }
      throw new Error(data.error ?? "Generation failed. Check connection.");
    }
    return mapApiToResult(data);
  } catch (e) {
    if (import.meta.env.DEV) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.startsWith("Not enough credits")) {
        throw e;
      }
      return runClientPipeline(files, briefText, stylePack);
    }
    throw e instanceof Error
      ? e
      : new Error("Generation failed. Check connection.");
  }
}