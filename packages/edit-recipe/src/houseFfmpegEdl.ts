import type { HouseGrade, HouseReelProject } from "./houseReel.js";
import { houseFfmpegEqFilter } from "./houseReel.js";

export const HOUSE_PORTRAIT_WIDTH = 1080;
export const HOUSE_PORTRAIT_HEIGHT = 1920;
export const HOUSE_EXPORT_FPS = 30;

/** Portrait cover scale/crop used on every decoded shot (reference §5). */
export const HOUSE_PORTRAIT_SCALE_CROP =
  `scale=${HOUSE_PORTRAIT_WIDTH}:${HOUSE_PORTRAIT_HEIGHT}:force_original_aspect_ratio=increase,crop=${HOUSE_PORTRAIT_WIDTH}:${HOUSE_PORTRAIT_HEIGHT}`;

/**
 * Explicit rotation when container metadata says landscape storage / portrait display.
 * Apply before scale/crop (reference §5 HEVC -90).
 */
export function houseFfmpegRotationFilter(rotation?: number): string | undefined {
  if (rotation == null || rotation === 0) return undefined;
  const n = ((rotation % 360) + 360) % 360;
  if (n === 90 || rotation === 90) return "transpose=1";
  if (n === 270 || rotation === -90) return "transpose=2";
  if (n === 180) return "transpose=1,transpose=1";
  return undefined;
}

export function housePortraitVideoFilterChain(
  grade: HouseGrade,
  extra?: string,
  rotation?: number,
): string {
  const rot = houseFfmpegRotationFilter(rotation);
  const parts = [
    rot,
    HOUSE_PORTRAIT_SCALE_CROP,
    `fps=${HOUSE_EXPORT_FPS}`,
    houseFfmpegEqFilter(grade),
    "format=yuv420p",
  ];
  if (extra) parts.splice(rot ? 3 : 2, 0, extra);
  return parts.filter(Boolean).join(",");
}

export type HouseShotRow = HouseReelProject["shots"][number];

export interface HouseShotFfmpegPlan {
  /** Output timeline segment [t0, t1) seconds. */
  t0: number;
  t1: number;
  durationSec: number;
  /** Local filesystem path to decoded source media. */
  inputPath: string;
  /** Seek into source before trim (seconds). */
  ss: number;
  /** Source span seconds consumed before setpts speed (if speed !== 1). */
  sourceSpanSec: number;
  /** setpts factor: output_dur = source_span / speed */
  speed: number;
  vf: string;
  section: "hook" | "body" | "end";
}

function gradeForShot(
  shot: HouseShotRow,
  hook: HouseReelProject["hook"],
  bodyGrade: HouseGrade,
): HouseGrade {
  if (shot.type === "hook" && hook?.grade) {
    return hook.grade;
  }
  return bodyGrade;
}

function resolveClipPath(
  shot: HouseShotRow,
  clipById: Map<string, string>,
  hook: HouseReelProject["hook"],
): string | undefined {
  const clipId = "clip" in shot ? shot.clip : undefined;
  if (clipId && clipById.has(clipId)) return clipById.get(clipId);
  if (shot.type === "hook" && hook?.clip) return clipById.get(hook.clip) ?? hook.clip;
  return clipId ? clipById.get(clipId) : undefined;
}

/** Build per-shot ffmpeg trim plans for the output timeline. */
export function buildHouseShotFfmpegPlans(input: {
  house: HouseReelProject;
  clipLocalPaths: Map<string, string>;
  bodyGrade: HouseGrade;
  sectionEndStart?: number;
}): HouseShotFfmpegPlan[] {
  const { house, bodyGrade } = input;
  const hook = house.hook;
  const clipById = new Map<string, string>();
  for (const c of house.sources.clips) {
    const local = input.clipLocalPaths.get(c.id) ?? input.clipLocalPaths.get(c.file);
    if (local) clipById.set(c.id, local);
    if (local) clipById.set(c.file, local);
  }
  if (hook?.clip) {
    const h = input.clipLocalPaths.get(hook.clip);
    if (h) clipById.set(hook.clip, h);
  }

  const endStart =
    input.sectionEndStart ??
    house.endCard?.start ??
    Number.POSITIVE_INFINITY;

  const plans: HouseShotFfmpegPlan[] = [];
  for (const shot of house.shots) {
    const t0 = shot.t0;
    const t1 = Math.min(shot.t1, endStart);
    if (t1 <= t0 + 0.02) continue;
    const durationSec = t1 - t0;
    const inputPath = resolveClipPath(shot, clipById, hook);
    if (!inputPath) continue;

    let ss = shot.type !== "hook" && "ss" in shot ? (shot.ss ?? 0) : 0;
    let speed = shot.type === "sr" && shot.speed ? shot.speed : 1;
    let sourceSpanSec = durationSec * speed;

    if (shot.type === "hook" && hook) {
      ss = hook.in ?? 0;
      const hookSrc = (hook.out ?? ss + 1) - ss;
      if (hook.speed != null && hook.speed > 0) {
        speed = hook.speed;
        sourceSpanSec = durationSec * speed;
      } else {
        sourceSpanSec = hookSrc;
        speed = sourceSpanSec > 0 ? sourceSpanSec / durationSec : 1;
      }
    }

    const section: HouseShotFfmpegPlan["section"] =
      t0 < (hook?.hookEnd ?? 4.9) ? "hook" : "body";

    const grade = gradeForShot(shot, hook, bodyGrade);
    const shotClipId = "clip" in shot ? shot.clip : undefined;
    const clipRow = house.sources.clips.find(
      (c) =>
        c.id === shotClipId ||
        c.file === shotClipId ||
        (shotClipId ? c.file.endsWith(String(shotClipId)) : false),
    );
    const rotation = clipRow?.mediaProbe?.rotation;
    const vf = housePortraitVideoFilterChain(
      grade,
      speed !== 1 ? `setpts=PTS/${speed}` : undefined,
      rotation,
    );

    plans.push({
      t0,
      t1,
      durationSec,
      inputPath,
      ss,
      sourceSpanSec,
      speed,
      vf,
      section,
    });
  }
  return plans;
}

/** ffmpeg argv fragment: libx264 High 30fps portrait (reference §3). */
export function houseH264EncodeArgs(crf = 15, preset: "medium" | "slow" = "medium"): string[] {
  return [
    "-c:v",
    "libx264",
    "-preset",
    preset,
    "-crf",
    String(crf),
    "-profile:v",
    "high",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(HOUSE_EXPORT_FPS),
  ];
}