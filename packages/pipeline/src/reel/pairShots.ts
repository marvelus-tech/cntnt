import type { PhraseEdl, HouseReelProject } from "@cntnt/edit-recipe";

type ClipSource = HouseReelProject["sources"]["clips"][number];
import { phraseOutputSpans } from "@cntnt/edit-recipe";

/** Naive B-roll pairing: hook clip under hook phrases, rotate clips on line/outro rows. */
export function pairShotsToPhrases(
  phrases: PhraseEdl[],
  clips: ClipSource[],
): HouseReelProject["shots"] {
  if (clips.length === 0 || phrases.length === 0) return [];

  const spans = phraseOutputSpans(phrases);
  const hookClip =
    clips.find((c) => c.kind === "hook") ?? clips[0]!;
  const broll = clips.filter((c) => c.id !== hookClip.id);
  const shots: HouseReelProject["shots"] = [];

  let hookEnd = 0;
  for (let i = 0; i < phrases.length; i++) {
    const p = phrases[i]!;
    const span = spans[i]!;
    if (p.kind === "hook") {
      hookEnd = Math.max(hookEnd, span.outEnd);
    }
  }

  if (hookEnd > 0) {
    shots.push({
      t0: 0,
      t1: hookEnd,
      type: "hook",
      clip: hookClip.id,
    });
  }

  let clipCursor = 0;
  for (let i = 0; i < phrases.length; i++) {
    const p = phrases[i]!;
    const span = spans[i]!;
    if (p.kind === "hook" && hookEnd > 0) continue;
    if (span.outEnd <= span.outStart) continue;

    const clip =
      broll.length > 0
        ? broll[clipCursor % broll.length]!
        : hookClip;
    clipCursor++;

    const energy =
      p.kind === "laugh" ? 1.14 : p.kind === "outro" ? 1.05 : 1.1;
    shots.push({
      t0: span.outStart,
      t1: span.outEnd,
      type: "vid",
      clip: clip.id,
      ss: 0,
      z0: energy - 0.05,
      z1: energy + 0.06,
      scr: p.kind === "hook" ? 0.5 : 0.62,
    });
  }

  return mergeAdjacentVidShots(shots);
}

function mergeAdjacentVidShots(
  shots: HouseReelProject["shots"],
): HouseReelProject["shots"] {
  if (shots.length < 2) return shots;
  const out: HouseReelProject["shots"] = [];
  for (const shot of shots) {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.type === "vid" &&
      shot.type === "vid" &&
      prev.clip === shot.clip &&
      Math.abs(prev.t1 - shot.t0) < 0.05
    ) {
      prev.t1 = shot.t1;
      continue;
    }
    out.push({ ...shot });
  }
  return out;
}