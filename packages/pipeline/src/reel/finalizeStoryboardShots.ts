import type { HouseReelProject } from "@cntnt/edit-recipe";
import { clampShotsToClipProbe } from "./clampShotsToClipProbe.js";
import type { HouseShot } from "./storyboardTimeline.js";
import {
  balanceMultiClipShots,
  ensureShotsCoverTimeline,
  mergeOutputShots,
} from "./storyboardTimeline.js";

type ClipSource = HouseReelProject["sources"]["clips"][number];

/**
 * Clamp to probe, cover gaps, and balance multi-clip screen time before export.
 */
export function finalizeStoryboardShots(
  shots: HouseShot[],
  clips: ClipSource[],
  outputDurationSec: number,
  endCard: { start: number; hold: number } | undefined,
  hookClip: ClipSource | undefined,
): HouseShot[] {
  const hold = endCard?.hold ?? 0.87;
  let out = clampShotsToClipProbe(shots, clips);
  out = ensureShotsCoverTimeline(out, clips, hookClip, outputDurationSec, hold);
  out = balanceMultiClipShots(out, clips, outputDurationSec, endCard, hookClip);
  out = ensureShotsCoverTimeline(out, clips, hookClip, outputDurationSec, hold);
  return mergeOutputShots(out);
}