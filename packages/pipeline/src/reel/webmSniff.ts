/** Heuristic Matroska/WebM sniff (no full EBML parser). */

const VIDEO_CODEC_MARKERS = [
  "V_MPEG4/ISO/AVC",
  "V_MPEG4/ISO/AVC1",
  "V_VP8",
  "V_VP9",
  "V_AV1",
] as const;

export function isEbmlWebm(bytes: Buffer): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  );
}

/** True when the container includes a video track codec (e.g. H.264-in-WebM smoke assets). */
export function webmContainerHasVideoTrack(bytes: Buffer): boolean {
  if (!isEbmlWebm(bytes)) return false;
  const hay = bytes.toString("latin1");
  return VIDEO_CODEC_MARKERS.some((marker) => hay.includes(marker));
}

const AUDIO_CODEC_MARKERS = ["A_OPUS", "A_VORBIS", "A_AAC"] as const;

/** True when Matroska has audio codecs and no known video codec (browser mic-only WebM). */
export function webmContainerIsOpusOnly(bytes: Buffer): boolean {
  if (!isEbmlWebm(bytes)) return false;
  if (webmContainerHasVideoTrack(bytes)) return false;
  const hay = bytes.toString("latin1");
  return AUDIO_CODEC_MARKERS.some((marker) => hay.includes(marker));
}