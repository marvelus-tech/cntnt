/** Returns true when the browser cannot decode this mime for <video>. */
export function videoMimeUnsupported(mime: string): boolean {
  if (typeof document === "undefined") return false;
  const probe = document.createElement("video");
  if (!mime.trim()) return true;
  const hint = probe.canPlayType(mime);
  return hint === "";
}

/** Sample whether the current frame has any non-blank pixels (32×32). */
export function videoFrameHasVisiblePixels(video: HTMLVideoElement): boolean {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  try {
    ctx.drawImage(video, 0, 0, 32, 32);
  } catch {
    return false;
  }
  const { data } = ctx.getImageData(0, 0, 32, 32);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const a = data[i + 3]!;
    if (a > 12 && (r > 18 || g > 18 || b > 18)) return true;
  }
  return false;
}