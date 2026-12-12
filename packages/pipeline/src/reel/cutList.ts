import type { PhraseEdl } from "@cntnt/edit-recipe";
import { phraseOutputSpans } from "@cntnt/edit-recipe";

export interface CutListRow {
  id: string;
  src: string;
  sourceStart: number;
  sourceEnd: number;
  outputStart: number;
  outputEnd: number;
  gapAfter: number;
  kind: PhraseEdl["kind"];
  text: string;
  approved: boolean;
  cutHint?: string;
}

export interface BuildCutListOptions {
  /** When false, phrases stay in source order (no auto-reorder). Default true = preserve order. */
  preserveOrder?: boolean;
  /** All rows must be approved before assembly. */
  requireManualApprove?: boolean;
}

/**
 * Build editable cut list table rows from phrase EDL.
 * Does not reorder unless caller passes a reordered phrase array after creator review.
 */
export function buildCutListFromPhrases(
  phrases: PhraseEdl[],
  options: BuildCutListOptions = {},
): CutListRow[] {
  const ordered = options.preserveOrder !== false ? [...phrases] : phrases;
  const spans = phraseOutputSpans(ordered);
  return ordered.map((p, i) => ({
    id: p.id,
    src: p.src,
    sourceStart: p.s,
    sourceEnd: p.e,
    outputStart: spans[i]!.outStart,
    outputEnd: spans[i]!.outEnd,
    gapAfter: p.gapAfter,
    kind: p.kind,
    text: p.text,
    approved: p.approved,
    cutHint: p.cutHint,
  }));
}

export function cutListReadyForAssembly(
  rows: CutListRow[],
  options: BuildCutListOptions = {},
): boolean {
  if (options.requireManualApprove === false) return rows.length > 0;
  return rows.length > 0 && rows.every((r) => r.approved);
}