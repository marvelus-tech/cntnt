import type { HouseReelProject, PhraseEdl } from "@cntnt/edit-recipe";
import { END_HOLD_SEC, outputTimelineDurationSec } from "./buildCaptionPlan.js";
import { MAX_EXPORT_SECONDS } from "../studioLimits.js";

export function mainVoiceProbeDurationSec(
  house: HouseReelProject,
): number | undefined {
  const main =
    house.sources.voice.find((v) => v.id === "main") ??
    house.sources.voice[0];
  const probe = main?.mediaProbe;
  if (!probe || probe.probeSource === "infer") return undefined;
  const d = probe.durationSec;
  if (typeof d !== "number" || !Number.isFinite(d) || d <= 0) return undefined;
  return d;
}

/**
 * Recipe/export clock follows phrase EDL + end hold, optionally floored by probed
 * voice length when phrases end well before the uploaded take ends.
 */
export function resolveHouseRecipeDurationSec(
  phrases: PhraseEdl[],
  voiceProbeSec?: number,
  maxExportSec: number = MAX_EXPORT_SECONDS,
): number {
  const fromPhrases = outputTimelineDurationSec(phrases);
  let resolved = fromPhrases;
  if (voiceProbeSec != null && voiceProbeSec > 0) {
    const voiceTimeline = Math.ceil(voiceProbeSec + END_HOLD_SEC);
    const phraseBodySec = fromPhrases - END_HOLD_SEC;
    if (voiceTimeline > fromPhrases + 0.35 && phraseBodySec < voiceProbeSec * 0.92) {
      resolved = Math.max(resolved, Math.min(voiceTimeline, maxExportSec));
    }
  }
  return Math.min(Math.max(4, Math.round(resolved * 100) / 100), maxExportSec);
}