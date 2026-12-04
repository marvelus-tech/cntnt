import type { Chunk, RawDocument } from "./types.js";

const TARGET_CHARS = 600;
const OVERLAP_CHARS = 80;

/** Rough token estimate for logging and limits (not tokenizer-accurate). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Simple character-window chunker with overlap.
 * TODO: heading-aware splits for markdown; token-based windows for embed models.
 */
export function chunkDocument(doc: RawDocument): Chunk[] {
  const text = doc.text;
  if (text.length <= TARGET_CHARS) {
    return [
      {
        id: `${doc.id}_0`,
        sourceId: doc.id,
        ordinal: 0,
        text,
        tokenEstimate: estimateTokens(text),
      },
    ];
  }

  const chunks: Chunk[] = [];
  let start = 0;
  let ordinal = 0;

  while (start < text.length) {
    const end = Math.min(start + TARGET_CHARS, text.length);
    const slice = text.slice(start, end);
    chunks.push({
      id: `${doc.id}_${ordinal}`,
      sourceId: doc.id,
      ordinal,
      text: slice,
      tokenEstimate: estimateTokens(slice),
    });
    if (end >= text.length) break;
    start = end - OVERLAP_CHARS;
    ordinal += 1;
  }

  return chunks;
}