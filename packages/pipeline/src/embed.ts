import type { Chunk, EmbeddedChunk } from "./types.js";

const STUB_DIM = 8;

/**
 * Stub embedder: deterministic pseudo-vector from chunk text.
 * TODO: xAI / OpenAI embeddings API; persist to Vercel Postgres pgvector.
 */
export async function embedChunks(chunks: Chunk[]): Promise<EmbeddedChunk[]> {
  return chunks.map((chunk) => ({
    ...chunk,
    vector: pseudoEmbed(chunk.text),
  }));
}

function pseudoEmbed(text: string): number[] {
  const out = new Array<number>(STUB_DIM).fill(0);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out[i % STUB_DIM] = (out[i % STUB_DIM] ?? 0) + code / 255;
  }
  const mag = Math.hypot(...out) || 1;
  return out.map((v) => v / mag);
}