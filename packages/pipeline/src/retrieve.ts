import type { EmbeddedChunk, GenerationBrief } from "./types.js";

export interface ScoredChunk extends EmbeddedChunk {
  score: number;
}

function briefToQuery(brief: GenerationBrief): string {
  return [brief.angle, brief.audience, brief.cta, brief.notes]
    .filter(Boolean)
    .join(" ");
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return dot;
}

/**
 * Stub retrieval: cosine similarity against a pseudo query vector.
 * TODO: pgvector SQL, MMR re-ranking, hybrid keyword search.
 */
export async function retrieveTopK(
  chunks: EmbeddedChunk[],
  brief: GenerationBrief,
  k = 8,
): Promise<ScoredChunk[]> {
  const queryVec = pseudoQueryVector(briefToQuery(brief));
  const scored = chunks.map((chunk) => ({
    ...chunk,
    score: cosine(chunk.vector, queryVec),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

function pseudoQueryVector(query: string): number[] {
  const dim = chunksDim();
  const out = new Array<number>(dim).fill(0);
  for (let i = 0; i < query.length; i += 1) {
    out[i % dim] = (out[i % dim] ?? 0) + query.charCodeAt(i) / 255;
  }
  const mag = Math.hypot(...out) || 1;
  return out.map((v) => v / mag);
}

function chunksDim(): number {
  return 8;
}