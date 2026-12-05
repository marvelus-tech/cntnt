import type { EditRecipe } from "@cntnt/edit-recipe";

export interface MaskKeyframeResult {
  timeSec: number;
  maskPath: string | null;
}

/**
 * v1 rembg keyframes: worker extracts frames at keyframe times and runs rembg.
 * This module defines the contract and interpolation helper for the Modal worker.
 */
export function listMaskKeyframeTimes(recipe: EditRecipe): number[] {
  if (!recipe.maskTrack || recipe.maskTrack.mode === "none") {
    return [];
  }
  return recipe.maskTrack.keyframes.map((k) => k.timeSec);
}

export function interpolateMaskTime(
  recipe: EditRecipe,
  timeSec: number,
): { fromIndex: number; toIndex: number; t: number } | null {
  if (!recipe.maskTrack?.interpolate) return null;
  const times = listMaskKeyframeTimes(recipe);
  if (times.length < 2) return null;
  if (timeSec <= times[0]!) return { fromIndex: 0, toIndex: 0, t: 0 };
  const last = times[times.length - 1]!;
  if (timeSec >= last) {
    return {
      fromIndex: times.length - 1,
      toIndex: times.length - 1,
      t: 0,
    };
  }
  for (let i = 0; i < times.length - 1; i++) {
    const a = times[i]!;
    const b = times[i + 1]!;
    if (timeSec >= a && timeSec <= b) {
      const t = (timeSec - a) / (b - a);
      return { fromIndex: i, toIndex: i + 1, t };
    }
  }
  return null;
}

/** Env-gated: set RENDER_WORKER_REM BG=1 on Modal to enable Python rembg step */
export function rembgEnabledFromEnv(env: NodeJS.ProcessEnv): boolean {
  return env.RENDER_REMBG === "1" || env.RENDER_REMBG === "true";
}

export function rembgStubMessage(): string {
  return "rembg disabled: set RENDER_REMBG=1 on Modal image with Python rembg installed";
}