import type { LoudnessMeasurement } from "./types.js";
import { REFERENCE_MASTER_LOUDNESS } from "./types.js";

/** Parse ffmpeg `ebur128=peak=true` summary lines or JSON sidecar. */
export function parseEbur128Stderr(stderr: string): LoudnessMeasurement {
  const out: LoudnessMeasurement = {};
  const integrated = stderr.match(
    /I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/i,
  )?.[1];
  const tp = stderr.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/i)?.[1];
  const lra = stderr.match(/LRA:\s*(-?\d+(?:\.\d+)?)\s*LU/i)?.[1];
  if (integrated) out.integratedLufs = Number(integrated);
  if (tp) out.truePeakDbtp = Number(tp);
  if (lra) out.lra = Number(lra);
  return out;
}

export function parseLoudnormJson(stdout: string): LoudnessMeasurement {
  const match = stdout.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  if (!match) return {};
  try {
    const data = JSON.parse(match[0]) as {
      input_i?: string;
      input_tp?: string;
      input_lra?: string;
    };
    return {
      integratedLufs: data.input_i ? Number(data.input_i) : undefined,
      truePeakDbtp: data.input_tp ? Number(data.input_tp) : undefined,
      lra: data.input_lra ? Number(data.input_lra) : undefined,
    };
  } catch {
    return {};
  }
}

export function evaluateLoudnessGate(
  sample: LoudnessMeasurement,
  opts: {
    integratedLufsTarget?: number;
    integratedLufsTolerance?: number;
    truePeakMaxDbtp?: number;
  } = {},
): { pass: boolean; failures: string[] } {
  const target =
    opts.integratedLufsTarget ?? REFERENCE_MASTER_LOUDNESS.integratedLufsTarget;
  const tol =
    opts.integratedLufsTolerance ??
    REFERENCE_MASTER_LOUDNESS.integratedLufsTolerance;
  const tpMax =
    opts.truePeakMaxDbtp ?? REFERENCE_MASTER_LOUDNESS.truePeakMaxDbtp;

  const failures: string[] = [];
  if (sample.integratedLufs === undefined) {
    failures.push("loudness: missing integrated LUFS measurement");
  } else if (Math.abs(sample.integratedLufs - target) > tol) {
    failures.push(
      `loudness: integrated ${sample.integratedLufs.toFixed(1)} LUFS expected ~${target} (±${tol})`,
    );
  }
  if (sample.truePeakDbtp === undefined) {
    failures.push("loudness: missing true peak");
  } else if (sample.truePeakDbtp > tpMax) {
    failures.push(
      `loudness: true peak ${sample.truePeakDbtp.toFixed(1)} dBTP exceeds ${tpMax} dBTP`,
    );
  }
  return { pass: failures.length === 0, failures };
}