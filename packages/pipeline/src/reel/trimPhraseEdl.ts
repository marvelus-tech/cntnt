import { phraseOutputSpans, type PhraseEdl } from "@cntnt/edit-recipe";
import { END_HOLD_SEC, outputTimelineDurationSec } from "./buildCaptionPlan.js";
import { MAX_EXPORT_SECONDS } from "../studioLimits.js";

function phraseIndexToDrop(phrases: PhraseEdl[]): number {
  const hookOnly =
    phrases.length > 0 && phrases.every((p) => p.kind === "hook");
  if (hookOnly) return -1;

  for (let i = phrases.length - 1; i >= 0; i--) {
    const p = phrases[i]!;
    if (p.kind === "hook") continue;
    if (p.kind === "outro" && i === phrases.length - 1 && phrases.length > 1) {
      continue;
    }
    return i;
  }
  for (let i = phrases.length - 1; i >= 0; i--) {
    if (phrases[i]!.kind !== "hook") return i;
  }
  return -1;
}

export interface TrimPhraseEdlResult {
  phrases: PhraseEdl[];
  trimmed: boolean;
  droppedPhraseIds: string[];
  outputDurationSec: number;
}

/**
 * House reels target ~60s on the output clock. Drops trailing body phrases
 * first, then outros, while keeping hook phrases when possible.
 */
export function trimPhrasesToTargetReelDuration(
  phrases: PhraseEdl[],
  maxOutputSec: number = MAX_EXPORT_SECONDS,
): TrimPhraseEdlResult {
  const budget = Math.max(maxOutputSec - END_HOLD_SEC, 4);
  let working = [...phrases];
  const dropped: string[] = [];

  while (
    working.length > 0 &&
    outputTimelineDurationSec(working) - END_HOLD_SEC > budget + 0.01
  ) {
    const idx = phraseIndexToDrop(working);
    if (idx < 0) break;
    dropped.push(working[idx]!.id);
    working = working.filter((_, i) => i !== idx);
  }

  const outputDurationSec = outputTimelineDurationSec(working);
  return {
    phrases: working,
    trimmed: dropped.length > 0,
    droppedPhraseIds: dropped,
    outputDurationSec,
  };
}

/** Clamp recipe duration to export cap after phrase trim. */
export function cappedRecipeDurationSec(
  phrases: PhraseEdl[],
  maxExportSec: number = MAX_EXPORT_SECONDS,
): number {
  const fromPhrases = outputTimelineDurationSec(phrases);
  return Math.min(Math.ceil(fromPhrases), maxExportSec);
}

/** For audit: sum probed source seconds on uploaded clips (stub probe uses path heuristics). */
export function sumProbedClipDurationSec(
  ingest: Array<{ role: string; probe: { durationSec?: number } }>,
): number {
  return ingest
    .filter((row) => row.role === "clip" || row.role === "voice")
    .reduce((sum, row) => sum + (row.probe.durationSec ?? 0), 0);
}
