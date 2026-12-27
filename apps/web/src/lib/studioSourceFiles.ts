import {
  MAX_STUDIO_DOCUMENT_BYTES,
  MAX_STUDIO_MEDIA_BYTES,
  MAX_STUDIO_MEDIA_TOTAL_BYTES,
  TARGET_REEL_SECONDS,
  mbFromBytes,
} from "@cntnt/pipeline";

export const MAX_SOURCE_FILES = 6;

export function isStudioMediaSource(file: File): boolean {
  return isImageSource(file) || isVideoSource(file) || isAudioSource(file);
}

export function perFileByteLimit(file: File): number {
  return isDocumentSource(file)
    ? MAX_STUDIO_DOCUMENT_BYTES
    : MAX_STUDIO_MEDIA_BYTES;
}

export function maxDocumentMb(): number {
  return mbFromBytes(MAX_STUDIO_DOCUMENT_BYTES);
}

export function maxMediaMb(): number {
  return mbFromBytes(MAX_STUDIO_MEDIA_BYTES);
}

export function maxMediaTotalMb(): number {
  return mbFromBytes(MAX_STUDIO_MEDIA_TOTAL_BYTES);
}

export function totalMediaBytes(files: File[]): number {
  return files
    .filter(isStudioMediaSource)
    .reduce((sum, f) => sum + f.size, 0);
}

export type StudioFileRejectReason =
  | "type"
  | "file-too-large"
  | "total-too-large"
  | "count";

export function validateStudioFileAdd(
  file: File,
  current: File[],
): { ok: true } | { ok: false; reason: StudioFileRejectReason } {
  if (!isAllowedSource(file)) {
    return { ok: false, reason: "type" };
  }
  const cap = perFileByteLimit(file);
  if (file.size > cap) {
    return { ok: false, reason: "file-too-large" };
  }
  if (isStudioMediaSource(file)) {
    const nextTotal = totalMediaBytes(current) + file.size;
    if (nextTotal > MAX_STUDIO_MEDIA_TOTAL_BYTES) {
      return { ok: false, reason: "total-too-large" };
    }
  }
  return { ok: true };
}

export function studioMediaLimitsSummary(): string {
  return [
    `Up to ${MAX_SOURCE_FILES} files.`,
    `Video and audio: ${maxMediaMb()} MB per file, ${maxMediaTotalMb()} MB total.`,
    `Finished reel length is about ${TARGET_REEL_SECONDS} seconds.`,
    `Documents: ${maxDocumentMb()} MB each.`,
  ].join(" ");
}

export function studioFileRejectMessage(
  file: File,
  reason: StudioFileRejectReason,
): string {
  if (reason === "type") {
    return "Use images, video (including .mp4 and .mov), audio, or text documents (.txt, .md, .pdf, .docx).";
  }
  if (reason === "file-too-large") {
    if (isDocumentSource(file)) {
      return `${file.name} is over ${maxDocumentMb()} MB. Documents for brief context must be ${maxDocumentMb()} MB or less each.`;
    }
    return `${file.name} is over ${maxMediaMb()} MB. Each video or audio clip must be ${maxMediaMb()} MB or less.`;
  }
  if (reason === "total-too-large") {
    return `Adding ${file.name} would pass the ${maxMediaTotalMb()} MB total media limit for one reel. Remove a clip or use a smaller file.`;
  }
  return `Maximum of ${MAX_SOURCE_FILES} files reached.`;
}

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

export function isAudioSource(file: File): boolean {
  return (
    file.type.startsWith("audio/") ||
    /^voiceover-/i.test(file.name) ||
    /\.(m4a|wav|mp3|aac)$/i.test(file.name)
  );
}

/** Video only; audio/webm voiceover takes are not video. */
export function isVideoSource(file: File): boolean {
  if (isAudioSource(file)) return false;
  return file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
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

/** @deprecated use maxDocumentMb or maxMediaMb */
export function maxIngestMb(): number {
  return maxDocumentMb();
}