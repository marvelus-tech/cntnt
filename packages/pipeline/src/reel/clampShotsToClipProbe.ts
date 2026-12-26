import type { HouseReelProject } from "@cntnt/edit-recipe";

function trustedClipDurationSec(
  clip: HouseReelProject["sources"]["clips"][number],
): number | undefined {
  const probe = clip.mediaProbe;
  if (!probe || probe.probeSource === "infer") return undefined;
  const d = probe.durationSec;
  if (typeof d !== "number" || !Number.isFinite(d) || d <= 0.05) return undefined;
  return d;
}

/** Clamp shot source offset and span so we never seek past the probed clip tail. */
export function clampShotsToClipProbe(
  shots: HouseReelProject["shots"],
  clips: HouseReelProject["sources"]["clips"],
): HouseReelProject["shots"] {
  const durById = new Map<string, number>();
  for (const clip of clips) {
    const d = trustedClipDurationSec(clip);
    if (d != null) durById.set(clip.id, d);
  }
  if (durById.size === 0) return shots;

  return shots.map((shot) => {
    if (!("clip" in shot) || !shot.clip) return shot;
    const dur = durById.get(shot.clip);
    if (dur == null) return shot;
    const shotDur = Math.max(0.05, shot.t1 - shot.t0);
    const rawSs =
      "ss" in shot && typeof shot.ss === "number" && Number.isFinite(shot.ss)
        ? shot.ss
        : 0;
    let ss = rawSs;
    ss = Math.max(0, ss);
    if (ss >= dur - 0.05) {
      ss = 0;
    }
    if (ss + shotDur > dur) {
      ss = Math.max(0, dur - shotDur);
    }
    const span = Math.min(shotDur, Math.max(0.05, dur - ss));
    if (Math.abs(ss - rawSs) < 1e-3 && Math.abs(span - shotDur) < 1e-3) {
      return shot;
    }
    const t1 = shot.t0 + span;
    if (!("ss" in shot)) {
      return { ...shot, t1: Math.min(shot.t1, t1) };
    }
    return { ...shot, ss, t1: Math.min(shot.t1, t1) };
  });
}