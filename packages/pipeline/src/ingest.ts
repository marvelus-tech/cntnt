import type { RawDocument } from "./types.js";
import { MAX_STUDIO_DOCUMENT_BYTES } from "./studioLimits.js";

/** Lazy-load parsers so serverless bundles do not pull pdfjs at cold start. */
async function parsePdfBuffer(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    const parsed = await parser.getText();
    return parsed.text.trim();
  } finally {
    await parser.destroy();
  }
}

async function parseDocxBuffer(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.default.extractRawText({ buffer });
  return result.value.trim();
}

const TEXT_MIMES = new Set([
  "text/plain",
  "text/markdown",
  "application/octet-stream",
]);

const PDF_MIMES = new Set(["application/pdf"]);
const DOCX_MIMES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/** Document ingest cap (alias for Studio document limit). */
export const MAX_INGEST_BYTES = MAX_STUDIO_DOCUMENT_BYTES;

export interface IngestInput {
  name: string;
  mime: string;
  bytes: Uint8Array | ArrayBuffer;
}

function toBuffer(input: IngestInput["bytes"]): Buffer {
  if (input instanceof Uint8Array) {
    return Buffer.from(input);
  }
  return Buffer.from(new Uint8Array(input));
}

async function extractText(input: IngestInput): Promise<string> {
  const buffer = toBuffer(input.bytes);
  if (buffer.byteLength > MAX_INGEST_BYTES) {
    throw new Error(
      `File too large (max ${Math.round(MAX_INGEST_BYTES / (1024 * 1024))} MB)`,
    );
  }

  const isPdf =
    PDF_MIMES.has(input.mime) || /\.pdf$/i.test(input.name);
  const isDocx =
    DOCX_MIMES.has(input.mime) || /\.docx$/i.test(input.name);
  const isText =
    TEXT_MIMES.has(input.mime) ||
    /\.(txt|md)$/i.test(input.name) ||
    input.mime.startsWith("text/");

  if (isPdf) {
    return parsePdfBuffer(buffer);
  }

  if (isDocx) {
    return parseDocxBuffer(buffer);
  }

  if (!isText) {
    throw new Error(
      `Unsupported type: ${input.mime}. Use .txt, .md, .pdf, or .docx.`,
    );
  }

  return new TextDecoder().decode(buffer).trim();
}

/**
 * Ingest plain text, markdown, PDF, and DOCX with size caps.
 */
export async function ingest(input: IngestInput): Promise<RawDocument> {
  const id = `doc_${crypto.randomUUID().slice(0, 8)}`;
  const buffer = toBuffer(input.bytes);

  const text = await extractText(input);
  if (!text) {
    throw new Error("Empty document after parsing");
  }

  return {
    id,
    name: input.name,
    mime: input.mime,
    text,
    byteLength: buffer.byteLength,
  };
}