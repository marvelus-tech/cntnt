/** Pixel variance on an RGB24 frame buffer (one sample frame). */
export function rgbBufferVariance(rgb: Uint8Array): number {
  if (rgb.length < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < rgb.length; i++) {
    const v = rgb[i]!;
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / rgb.length;
  const variance = sumSq / rgb.length - mean * mean;
  return variance;
}

export function evaluateFrameSanityGate(
  variance: number,
  opts: { minVariance?: number } = {},
): { pass: boolean; failures: string[] } {
  const min = opts.minVariance ?? 8;
  const failures: string[] = [];
  if (!Number.isFinite(variance) || variance < min) {
    failures.push(
      `frame: pixel variance ${variance.toFixed(2)} below ${min} (solid slate?)`,
    );
  }
  return { pass: failures.length === 0, failures };
}