import { MAX_INGEST_BYTES } from "@cntnt/pipeline";

export const MAX_SOURCE_FILES = 6;

export const SOURCE_ACCEPT =
  "image/*,video/*,video/quicktime,audio/*,.txt,.md,.pdf,.docx,.mp4,.mov,.m4v,.webm,.m4a,.wav,.mp3,.aac,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function isDocumentSource(file: File): boolean {
  return (
    /\.(txt|md|pdf|docx)$/i.test(file.name) ||
    file.type.startsWith("text/") ||
    file.type === "application/pdf" ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

export function isImageSource(file: File): boolean {
  return file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file.name);
}

export function isVideoSource(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
}

export function isAudioSource(file: File): boolean {
  return (
    file.type.startsWith("audio/") ||
    /\.(m4a|wav|mp3|aac|webm)$/i.test(file.name)
  );
}

export function voiceoverFileName(mime: string): string {
  const normalized = mime.toLowerCase();
  const ext = normalized.includes("webm")
    ? "webm"
    : normalized.includes("mp4") || normalized.includes("m4a")
      ? "m4a"
      : normalized.includes("wav")
        ? "wav"
        : "webm";
  return `voiceover-${Date.now()}.${ext}`;
}

export function isAllowedSource(file: File): boolean {
  return (
    isDocumentSource(file) ||
    isImageSource(file) ||
    isVideoSource(file) ||
    isAudioSource(file)
  );
}

export function hasReelMediaSources(files: File[]): boolean {
  return files.some((f) => isVideoSource(f) || isAudioSource(f));
}

/** Inferred studio output workflow (replaces manual Image/Reel toggle). */
export type ComposerOutputMode = "image" | "video";

/** Reel path when uploads include video or audio; otherwise caption/carousel. */
export function inferComposerOutputMode(files: File[]): ComposerOutputMode {
  return hasReelMediaSources(files) ? "video" : "image";
}

export function hasDocumentSources(files: File[]): boolean {
  return files.some(isDocumentSource);
}

export function maxIngestMb(): number {
  return Math.round(MAX_INGEST_BYTES / (1024 * 1024));
}