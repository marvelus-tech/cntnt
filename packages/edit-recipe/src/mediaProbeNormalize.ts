/** Optional numeric fields on house `mediaProbe` that Modal/ffprobe may send as JSON null. */
const MEDIA_PROBE_NULLABLE_NUMBER_KEYS = [
  "width",
  "height",
  "rotation",
  "fps",
  "durationSec",
  "audioSampleRate",
  "audioChannels",
  "audioStreamCount",
] as const;

/**
 * Strip JSON `null` from Modal `probe_media_web` payloads before Zod parse.
 * Audio probes often set video-only keys to null; clips without rotation metadata use `rotation: null`.
 */
export function coerceMediaProbeUnknown(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = { ...src };
  for (const key of MEDIA_PROBE_NULLABLE_NUMBER_KEYS) {
    if (out[key] === null) delete out[key];
  }
  if (out.ffprobe === null) delete out.ffprobe;
  return out;
}

/** Normalize a Modal web probe record for pipeline ingest (same rules as coerce). */
export function coerceModalMediaProbe(
  probe: Record<string, unknown>,
): Record<string, unknown> {
  return coerceMediaProbeUnknown(probe) as Record<string, unknown>;
}