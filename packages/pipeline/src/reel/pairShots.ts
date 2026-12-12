import type { PhraseEdl, HouseReelProject } from "@cntnt/edit-recipe";
import { buildOutputStoryboard } from "./storyboardTimeline.js";

type ClipSource = HouseReelProject["sources"]["clips"][number];

/** Back-compat: output-timeline storyboard shots only (no hook/endCard). */
export function pairShotsToPhrases(
  phrases: PhraseEdl[],
  clips: ClipSource[],
  stills: HouseReelProject["sources"]["stills"] = [],
): HouseReelProject["shots"] {
  if (clips.length === 0 || phrases.length === 0) return [];
  return buildOutputStoryboard(phrases, clips, stills).shots;
}