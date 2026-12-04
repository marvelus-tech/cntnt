import type { RawDocument } from "./types.js";

const TEXT_MIMES = new Set([
  "text/plain",
  "text/markdown",
  "application/octet-stream",
]);

export interface IngestInput {
  name: string;
  mime: string;
  bytes: Uint8Array | ArrayBuffer;
}

/**
 * MVP ingest: plain text and markdown only.
 * TODO: pdf-parse, mammoth (DOCX), size caps, async job queue on Vercel.
 */
export async function ingest(input: IngestInput): Promise<RawDocument> {
  const id = `doc_${crypto.randomUUID().slice(0, 8)}`;
  const buffer =
    input.bytes instanceof Uint8Array
      ? input.bytes
      : new Uint8Array(input.bytes);

  if (!TEXT_MIMES.has(input.mime) && !input.name.match(/\.(txt|md)$/i)) {
    throw new Error(
      `Unsupported type for MVP ingest: ${input.mime}. TODO: PDF/DOCX parsers.`,
    );
  }

  const text = new TextDecoder().decode(buffer).trim();
  if (!text) {
    throw new Error("Empty document after decode");
  }

  return {
    id,
    name: input.name,
    mime: input.mime,
    text,
    byteLength: buffer.byteLength,
  };
}