/** Sniff container so xAI batch STT gets the right filename and MIME (not fake .wav). */

import {
  isEbmlWebm,
  webmContainerHasVideoTrack,
  webmContainerIsOpusOnly,
} from "./webmSniff.js";

export interface TranscribeUploadMeta {
  mime: string;
  filename: string;
}

function extFromPath(sourcePath?: string): string | undefined {
  if (!sourcePath) return undefined;
  const base = sourcePath.replace(/^.*\//, "").toLowerCase();
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot + 1) : undefined;
}

export function inferTranscribeUploadMeta(
  bytes: Buffer,
  sourcePath?: string,
  sourceMime?: string,
): TranscribeUploadMeta {
  if (bytes.length >= 12) {
    const riff = bytes.toString("latin1", 0, 4);
    const wave = bytes.toString("latin1", 8, 12);
    if (riff === "RIFF" && wave === "WAVE") {
      return { mime: "audio/wav", filename: "audio.wav" };
    }
  }

  if (isEbmlWebm(bytes)) {
    if (webmContainerHasVideoTrack(bytes)) {
      return { mime: "video/webm", filename: "voice.webm" };
    }
    if (webmContainerIsOpusOnly(bytes)) {
      return { mime: "audio/webm", filename: "audio.webm" };
    }
    // Trust client video/* for H.264-in-WebM when codec strings are not plain ASCII in the file.
    if (sourceMime?.startsWith("video/")) {
      return { mime: "video/webm", filename: "voice.webm" };
    }
    return { mime: "audio/webm", filename: "audio.webm" };
  }

  if (bytes.length >= 8 && bytes.toString("latin1", 4, 8) === "ftyp") {
    const ext = extFromPath(sourcePath);
    if (ext === "m4a") {
      return { mime: "audio/mp4", filename: "audio.m4a" };
    }
    if (ext === "mov") {
      return { mime: "video/quicktime", filename: "video.mov" };
    }
    return { mime: "video/mp4", filename: "video.mp4" };
  }

  const ext = extFromPath(sourcePath);
  switch (ext) {
    case "webm":
      return { mime: "audio/webm", filename: "audio.webm" };
    case "m4a":
      return { mime: "audio/mp4", filename: "audio.m4a" };
    case "mp3":
      return { mime: "audio/mpeg", filename: "audio.mp3" };
    case "wav":
      return { mime: "audio/wav", filename: "audio.wav" };
    case "mov":
      return { mime: "video/quicktime", filename: "video.mov" };
    case "mp4":
    case "m4v":
      return { mime: "video/mp4", filename: "video.mp4" };
    default:
      break;
  }

  return { mime: "application/octet-stream", filename: "audio.bin" };
}