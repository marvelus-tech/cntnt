import { ZodError } from "zod";
import { REEL_PREPARE_FALLBACK } from "./userFacingErrors.js";

const MEDIA_PROBE_VALIDATION_HINT =
  "We could not read media metadata from your upload. Try re-uploading your voice and clips, or use MP4/M4A when possible.";

function isMediaProbeZodMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("mediaprobe") ||
    (lower.includes("invalid_type") &&
      lower.includes("received null") &&
      (lower.includes("width") ||
        lower.includes("height") ||
        lower.includes("rotation") ||
        lower.includes("fps")))
  );
}

/** User-facing message for `/api/media/house/prepare` failures (never raw Zod JSON). */
export function formatHousePrepareError(err: unknown): string {
  if (err instanceof ZodError) {
    const flat = err.flatten();
    const fieldErrors = Object.values(flat.fieldErrors).flat().filter(Boolean);
    const joined = [...err.issues.map((i) => i.message), ...fieldErrors].join("\n");
    if (isMediaProbeZodMessage(joined) || err.issues.some((i) => i.path.join(".").includes("mediaProbe"))) {
      console.warn("[cntnt] house prepare validation (mediaProbe)", err.issues);
      return MEDIA_PROBE_VALIDATION_HINT;
    }
    console.warn("[cntnt] house prepare validation", err.issues);
    return "Reel prepare validation failed. Check your uploads and try again.";
  }
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (msg.startsWith("[") && msg.includes("invalid_type")) {
      console.warn("[cntnt] house prepare validation (raw zod json)", msg.slice(0, 400));
      return MEDIA_PROBE_VALIDATION_HINT;
    }
    if (isMediaProbeZodMessage(msg)) {
      console.warn("[cntnt] house prepare validation (zod text)", msg.slice(0, 400));
      return MEDIA_PROBE_VALIDATION_HINT;
    }
    return msg || REEL_PREPARE_FALLBACK;
  }
  return REEL_PREPARE_FALLBACK;
}