import type { PhraseEdl, HouseReelProject } from "@cntnt/edit-recipe";
import {
  phraseOutputSpans,
  SOSHL_HOUSE_HOOK_GRADE,
} from "@cntnt/edit-recipe";
import { END_HOLD_SEC } from "./buildCaptionPlan.js";

type ClipSource = HouseReelProject["sources"]["clips"][number];
type StillSource = HouseReelProject["sources"]["stills"][number];
export type HouseShot = HouseReelProject["shots"][number];

const SCREEN_LINE =
  /\b(bot|chat|asked|screen|recording|scroll|results?|listings?|app)\b/i;
const STILL_LINE =
  /\b(listing|job|wage|zoo|officer|bag|paid|snack|allergen|screenshot|title)\b/i;
const FAST_SCREEN = /\b(scroll|disappoint|results?)\b/i;

/** Max continuous hook visual when multiple upload clips share the reel. */
const MULTI_CLIP_HOOK_VISUAL_CAP_SEC = 5.0;
const MIN_CLIP_ON_SCREEN_SEC = 3.0;
const MIN_SHOT_SEC = 1.0;
const MAX_SHOT_SEC = 6.0;

export interface OutputStoryboard {
  shots: HouseShot[];
  hook?: HouseReelProject["hook"];
  endCard?: HouseReelProject["endCard"];
}

export function inferClipKindFromName(fileOrPath: string): ClipSource["kind"] {
  const base = fileOrPath.replace(/^.*\//, "").toLowerCase();
  if (/hook|intro|open|sky/.test(base)) return "hook";
  if (/screen|record|chat|simulator|bot-ui/.test(base)) return "screen";
  return "broll";
}

/** Output seconds where the visual hook ends (reference §9.1 hookEnd). */
export function computeHookEndSec(phrases: PhraseEdl[]): number {
  const spans = phraseOutputSpans(phrases);
  let lastHook = -1;
  for (let i = 0; i < phrases.length; i++) {
    if (phrases[i]!.kind === "hook") lastHook = i;
    else if (lastHook >= 0) break;
  }
  if (lastHook < 0) return 0;
  const p = phrases[lastHook]!;
  const span = spans[lastHook]!;
  return round2(span.outEnd + p.gapAfter);
}

function phraseWindow(
  phrases: PhraseEdl[],
  spans: ReturnType<typeof phraseOutputSpans>,
  index: number,
): { t0: number; t1: number } {
  const p = phrases[index]!;
  const span = spans[index]!;
  return { t0: span.outStart, t1: round2(span.outEnd + p.gapAfter) };
}

function buildHookConfig(
  hookClip: ClipSource,
  hookEndSec: number,
): HouseReelProject["hook"] {
  return {
    clip: hookClip.file,
    in: 0.25,
    out: 5.15,
    speed: null,
    zoom: [1, 1.1],
    focusX: 0.5,
    focusY: 0.3,
    grade: { ...SOSHL_HOUSE_HOOK_GRADE },
    topScrim: 0.5,
    hookEnd: hookEndSec,
  };
}

function buildEndCard(
  phrases: PhraseEdl[],
  outputDurationSec: number,
): HouseReelProject["endCard"] {
  const spans = phraseOutputSpans(phrases);
  const outroIdx = phrases.findIndex((p) => p.kind === "outro");
  const trailingOutro = outroIdx >= 0 && outroIdx === phrases.length - 1;
  let start = outputDurationSec;
  if (trailingOutro) {
    start = spans[outroIdx]!.outStart;
  } else {
    const holdDefault = Math.min(1.1, outputDurationSec * 0.12);
    start = Math.max(outputDurationSec - holdDefault, 0);
  }
  const minStart = Math.max(0, outputDurationSec - Math.min(2.5, Math.max(0.5, END_HOLD_SEC)));
  start = Math.max(start, minStart);
  const hold = round2(Math.min(2.5, Math.max(0.5, outputDurationSec - start)));
  return { start: round2(start), hold };
}

function pickScreenClip(
  clips: ClipSource[],
  phraseText: string,
): ClipSource | undefined {
  const screens = clips.filter((c) => c.kind === "screen");
  if (screens.length === 0) return undefined;
  const lower = phraseText.toLowerCase();
  const named = screens.find((c) => {
    const base = c.file.replace(/^.*\//, "").toLowerCase();
    if (/\bbot\b/.test(lower) && /bot|chat/.test(base)) return true;
    if (/\bscroll\b/.test(lower) && /scroll|list/.test(base)) return true;
    return false;
  });
  return named ?? screens[0];
}

function uploadBrollClips(clips: ClipSource[]): ClipSource[] {
  return clips.filter((c) => c.kind !== "screen");
}

function hookVisualEndSec(hookEndSec: number, clips: ClipSource[]): number {
  if (hookEndSec <= 0.05) return 0;
  const broll = uploadBrollClips(clips);
  const hookSpan = 5.15 - 0.25;
  if (broll.length < 2) {
    return hookEndSec;
  }
  return Math.min(
    hookEndSec,
    MULTI_CLIP_HOOK_VISUAL_CAP_SEC,
    hookSpan,
  );
}

function pickBrollClip(
  clips: ClipSource[],
  hookClip: ClipSource,
  cursor: number,
): { clip: ClipSource; nextCursor: number } {
  const pool = clips.filter((c) => c.id !== hookClip.id && c.kind !== "screen");
  if (pool.length === 0) {
    return { clip: hookClip, nextCursor: cursor };
  }
  const clip = pool[cursor % pool.length]!;
  return { clip, nextCursor: cursor + 1 };
}

function stillForPhrase(
  stills: StillSource[],
  cursor: number,
): { still: StillSource; nextCursor: number } | undefined {
  if (stills.length === 0) return undefined;
  const still = stills[cursor % stills.length]!;
  return { still, nextCursor: cursor + 1 };
}

/**
 * Map phrase EDL rows to output-timeline shots (reference §9.2).
 * Heuristic pairing when vision labels are unavailable.
 */
export function buildOutputStoryboard(
  phrases: PhraseEdl[],
  clips: ClipSource[],
  stills: StillSource[],
): OutputStoryboard {
  if (phrases.length === 0) {
    return { shots: [] };
  }

  const spans = phraseOutputSpans(phrases);
  const hookEndSec = computeHookEndSec(phrases);
  const hookClip =
    clips.find((c) => c.kind === "hook") ?? clips[0];
  const shots: HouseShot[] = [];
  const outputDuration = phraseWindow(phrases, spans, phrases.length - 1).t1;

  const hookVisualEnd = hookClip ? hookVisualEndSec(hookEndSec, clips) : 0;
  if (hookClip && hookVisualEnd > 0.05) {
    const hookPhraseIds = phrases
      .filter((p) => p.kind === "hook")
      .map((p) => p.id);
    shots.push({
      t0: 0,
      t1: hookVisualEnd,
      type: "hook",
      clip: hookClip.id,
      phraseIds: hookPhraseIds,
      rationale: "Visual hook under opening lines",
    });
  }

  let brollCursor = 0;
  let stillCursor = 0;

  for (let i = 0; i < phrases.length; i++) {
    const phrase = phrases[i]!;
    const { t0, t1 } = phraseWindow(phrases, spans, i);
    if (phrase.kind === "hook" && hookVisualEnd > 0 && t1 <= hookVisualEnd + 0.02) {
      continue;
    }
    if (t1 - t0 < 0.02) continue;

    const text = phrase.text;

    if (SCREEN_LINE.test(text) && clips.some((c) => c.kind === "screen")) {
      const screen = pickScreenClip(clips, text);
      const speed = FAST_SCREEN.test(text) ? 1.9 : 0.6;
      shots.push({
        t0,
        t1,
        type: "sr",
        clip: screen?.id,
        ss: 0,
        speed,
        fy: 440,
        phraseIds: [phrase.id],
        rationale: "Screen recording when the voice names on-screen content",
      });
      continue;
    }

    if (
      (STILL_LINE.test(text) || phrase.kind === "line") &&
      stills.length > 0 &&
      STILL_LINE.test(text)
    ) {
      const picked = stillForPhrase(stills, stillCursor);
      if (picked) {
        stillCursor = picked.nextCursor;
        shots.push({
          t0,
          t1,
          type: "card",
          still: picked.still.id,
          w0: 1000,
          w1: 700,
          focus: [0.5, 0.45],
          phraseIds: [phrase.id],
          rationale: "Screenshot card matched to listing or job copy",
        });
        continue;
      }
    }

    if (!hookClip) continue;

    const { clip, nextCursor } = pickBrollClip(clips, hookClip, brollCursor);
    brollCursor = nextCursor;
    const zoomBase =
      phrase.kind === "laugh" ? 1.14 : phrase.kind === "outro" ? 1.05 : 1.1;
    shots.push({
      t0,
      t1,
      type: "vid",
      clip: clip.id,
      ss: phrase.kind === "outro" ? 0.5 : 0,
      z0: zoomBase - 0.05,
      z1: zoomBase + 0.06,
      scr: phrase.kind === "laugh" ? 0.72 : 0.62,
      phraseIds: [phrase.id],
      rationale:
        phrase.kind === "laugh"
          ? "Reaction B-roll under the beat"
          : phrase.kind === "outro"
            ? "Walking B-roll for outro"
            : "Creator B-roll under the line",
    });
  }

  const merged = mergeOutputShots(shots);
  const hook =
    hookClip && hookEndSec > 0
      ? buildHookConfig(hookClip, hookEndSec)
      : undefined;
  const endCard = buildEndCard(phrases, outputDuration);
  const covered = ensureShotsCoverTimeline(
    merged,
    clips,
    hookClip,
    outputDuration,
    endCard?.hold ?? END_HOLD_SEC,
  );

  return { shots: covered, hook, endCard };
}

/** Extend B-roll so output video is not ink-slate gaps before the end card. */
export function ensureShotsCoverTimeline(
  shots: HouseShot[],
  clips: ClipSource[],
  hookClip: ClipSource | undefined,
  outputDurationSec: number,
  endHoldSec: number,
): HouseShot[] {
  if (!hookClip || shots.length === 0 || clips.length === 0) {
    return shots;
  }
  const target = Math.max(0, outputDurationSec - Math.max(endHoldSec, 0.5) - 0.04);
  let cursor = 0;
  let brollCursor = 0;
  const out: HouseShot[] = [];

  const appendFill = (t0: number, t1: number) => {
    if (t1 - t0 < 0.04) return;
    const { clip, nextCursor } = pickBrollClip(clips, hookClip, brollCursor);
    brollCursor = nextCursor;
    out.push({
      t0: round2(t0),
      t1: round2(t1),
      type: "vid",
      clip: clip.id,
      ss: 0,
      z0: 1.05,
      z1: 1.1,
      scr: 0.62,
      rationale: "B-roll fill over uncovered timeline",
    });
    cursor = t1;
  };

  for (const shot of shots) {
    const t0 = shot.t0;
    const t1 = Math.min(shot.t1, target);
    if (t1 <= t0 + 0.02) continue;
    if (t0 > cursor + 0.04) {
      appendFill(cursor, Math.min(t0, target));
    }
    if (cursor >= target - 0.02) break;
    out.push({ ...shot, t0, t1 });
    cursor = Math.max(cursor, t1);
  }
  if (cursor < target - 0.04) {
    appendFill(cursor, target);
  }
  return mergeOutputShots(out);
}

export function mergeOutputShots(shots: HouseShot[]): HouseShot[] {
  if (shots.length < 2) return shots;
  const out: HouseShot[] = [];

  for (const shot of shots) {
    const prev = out[out.length - 1];
    if (prev && canMergeShots(prev, shot)) {
      prev.t1 = shot.t1;
      prev.phraseIds = [
        ...new Set([...(prev.phraseIds ?? []), ...(shot.phraseIds ?? [])]),
      ];
      if (shot.rationale && !prev.rationale) {
        prev.rationale = shot.rationale;
      }
      continue;
    }
    out.push({ ...shot });
  }
  return out;
}

function canMergeShots(a: HouseShot, b: HouseShot): boolean {
  if (a.type !== b.type) return false;
  if (Math.abs(a.t1 - b.t0) > 0.04) return false;
  if (a.type === "hook" || b.type === "hook") return false;
  if (a.type === "vid" && b.type === "vid") {
    return a.clip === b.clip;
  }
  if (a.type === "sr" && b.type === "sr") {
    return (a.clip ?? "") === (b.clip ?? "") && a.speed === b.speed;
  }
  if (a.type === "card" && b.type === "card") {
    return a.still === b.still;
  }
  return false;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clipShotDuration(shot: HouseShot, contentEnd: number): number {
  const t0 = shot.t0;
  const t1 = Math.min(shot.t1, contentEnd);
  return Math.max(0, t1 - t0);
}

function shotUsesClip(shot: HouseShot): shot is HouseShot & { clip: string } {
  return "clip" in shot && typeof shot.clip === "string" && shot.clip.length > 0;
}

function perClipScreenTime(
  shots: HouseShot[],
  clipIds: string[],
  contentEnd: number,
): Map<string, number> {
  const usage = new Map<string, number>();
  for (const id of clipIds) usage.set(id, 0);
  for (const shot of shots) {
    if (!shotUsesClip(shot) || shot.type === "card") continue;
    if (shot.t0 >= contentEnd - 0.02) continue;
    const dur = clipShotDuration(shot, contentEnd);
    usage.set(shot.clip, (usage.get(shot.clip) ?? 0) + dur);
  }
  return usage;
}

/**
 * When 2+ upload clips share a ~12s reel, keep both visible (no 10s monolith + flash).
 */
export function balanceMultiClipShots(
  shots: HouseShot[],
  clips: ClipSource[],
  outputDurationSec: number,
  endCard: { start: number; hold: number } | undefined,
  hookClip: ClipSource | undefined,
): HouseShot[] {
  const broll = uploadBrollClips(clips);
  if (broll.length < 2 || !hookClip) return shots;
  const contentEnd = round2(
    endCard?.start ??
      Math.max(0, outputDurationSec - Math.max(endCard?.hold ?? 0.87, 0.5) - 0.04),
  );
  if (contentEnd < MIN_CLIP_ON_SCREEN_SEC * 2) return shots;

  const clipIds = broll.map((c) => c.id);
  const usage = perClipScreenTime(shots, clipIds, contentEnd);
  const minUsage = Math.min(...clipIds.map((id) => usage.get(id) ?? 0));
  const maxUsage = Math.max(...clipIds.map((id) => usage.get(id) ?? 0));
  if (
    minUsage >= MIN_CLIP_ON_SCREEN_SEC - 0.05 &&
    maxUsage <= contentEnd * 0.72
  ) {
    return shots;
  }

  if (
    shots.some(
      (s) =>
        (s.type === "sr" || s.type === "card") &&
        s.t0 < contentEnd - 0.02,
    )
  ) {
    return shots;
  }

  const preserved = shots.filter(
    (s) => s.type === "card" || s.type === "sr" || s.t0 >= contentEnd - 0.02,
  );
  const hookShot = shots.find((s) => s.type === "hook" && s.t0 < 0.02);
  const hookDur =
    hookShot && hookShot.t1 - hookShot.t0 >= 0.2
      ? Math.min(hookShot.t1 - hookShot.t0, MULTI_CLIP_HOOK_VISUAL_CAP_SEC)
      : 0;

  const rebuilt: HouseShot[] = [];
  let t = 0;
  if (hookDur > 0.05 && hookShot) {
    rebuilt.push({
      ...hookShot,
      t0: 0,
      t1: round2(hookDur),
    });
    t = hookDur;
  }

  const bodyEnd = contentEnd;
  const segsNeeded = Math.max(broll.length * 2, Math.ceil((bodyEnd - t) / MAX_SHOT_SEC));
  const idealSeg = Math.max(
    MIN_SHOT_SEC,
    Math.min(MAX_SHOT_SEC, (bodyEnd - t) / segsNeeded),
  );
  let cursor = 0;
  while (t < bodyEnd - 0.03) {
    const clip = broll[cursor % broll.length]!;
    let segEnd = Math.min(bodyEnd, t + idealSeg);
    if (bodyEnd - segEnd > 0.03 && bodyEnd - segEnd < MIN_SHOT_SEC) {
      segEnd = bodyEnd;
    }
    if (segEnd - t < MIN_SHOT_SEC && rebuilt.length > 0) {
      const prev = rebuilt[rebuilt.length - 1]!;
      if (prev.type === "vid" || prev.type === "hook") {
        prev.t1 = round2(bodyEnd);
        break;
      }
    }
    rebuilt.push({
      t0: round2(t),
      t1: round2(segEnd),
      type: "vid",
      clip: clip.id,
      ss: 0,
      z0: 1.05,
      z1: 1.1,
      scr: 0.62,
      phraseIds: [],
      rationale: "Balanced B-roll across uploaded clips",
    });
    t = segEnd;
    cursor += 1;
  }

  for (const shot of preserved) {
    if (shot.t0 >= contentEnd - 0.02) {
      rebuilt.push(shot);
    }
  }

  return mergeOutputShots(
    rebuilt.sort((a, b) => a.t0 - b.t0),
  );
}