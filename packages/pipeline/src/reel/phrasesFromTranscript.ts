import type { PhraseEdl } from "@cntnt/edit-recipe";
import type { EnergyRegion } from "./energyRegions.js";
import type { TranscribeWord } from "./transcribe.js";

/** Reference §7.3 / vo_pipeline.py filler set. */
export const HOUSE_VOICE_FILLER_TOKENS = new Set([
  "um",
  "uh",
  "uhh",
  "uhm",
  "er",
  "erm",
  "ah",
  "ahh",
  "eh",
  "huh",
  "mm",
  "mmm",
  "uh-huh",
  "mm-mm",
]);

export const HOUSE_VOICE_KEEP_REACTIONS = new Set([
  "mm-hmm",
  "mmhmm",
  "mhm",
  "mhmm",
  "hmm",
  "hm",
]);

export const HOUSE_VOICE_STAMMER_ALLOWLIST = new Set([
  "and",
  "or",
  "to",
  "the",
  "a",
  "i",
]);

const LEAD = 0.08;
const TAIL = 0.12;
const WORD_LEAD = 0.04;
const WORD_TAIL = 0.06;
const SPLIT_GAP_SEC = 0.35;

export interface BuildPhrasesOptions {
  takeId: string;
  /** First N phrases tagged hook when still in the opening segment. */
  hookPhraseCount?: number;
}

export interface CleanWordsResult {
  words: TranscribeWord[];
  droppedFillers: number;
  droppedStammers: number;
}

function normalizeToken(text: string): string {
  return text.toLowerCase().replace(/[^\w'-]/g, "");
}

export function cleanTranscriptWords(words: TranscribeWord[]): CleanWordsResult {
  const out: TranscribeWord[] = [];
  let droppedFillers = 0;
  let droppedStammers = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const norm = normalizeToken(w.text);
    if (!norm) continue;
    if (HOUSE_VOICE_KEEP_REACTIONS.has(norm)) {
      out.push(w);
      continue;
    }
    if (HOUSE_VOICE_FILLER_TOKENS.has(norm)) {
      droppedFillers++;
      continue;
    }
    const prev = out[out.length - 1];
    if (
      prev &&
      normalizeToken(prev.text) === norm &&
      !HOUSE_VOICE_STAMMER_ALLOWLIST.has(norm)
    ) {
      droppedStammers++;
      continue;
    }
    out.push(w);
  }
  return { words: out, droppedFillers, droppedStammers };
}

export function gapAfterBetween(
  prevEnd: number,
  nextStart: number,
  prevText: string,
): { gap: number; clamped: boolean } {
  const raw = Math.max(0, nextStart - prevEnd);
  let gap: number;
  let clamped = false;
  if (raw > 0.55) {
    gap = 0.22;
    clamped = true;
  } else {
    const next = Math.min(0.35, Math.max(0.12, raw));
    clamped = next !== raw;
    gap = next;
  }
  if (/[?.]$/.test(prevText.trim())) {
    const withPunct = Math.max(gap, 0.26);
    clamped = clamped || withPunct !== gap;
    gap = withPunct;
  }
  return { gap, clamped };
}

function phraseKind(
  index: number,
  hookPhraseCount: number,
  text: string,
): PhraseEdl["kind"] {
  if (index < hookPhraseCount) return "hook";
  if (/^(ha|haha|lol)\b/i.test(text) || text.length < 12) {
    return "laugh";
  }
  return "line";
}

function regionForWordStart(
  regions: EnergyRegion[],
  start: number,
): EnergyRegion | undefined {
  for (const r of regions) {
    if (start >= r.startSec && start < r.endSec) return r;
  }
  let best: EnergyRegion | undefined;
  let bestDist = Infinity;
  for (const r of regions) {
    const mid = (r.startSec + r.endSec) / 2;
    const d = Math.abs(start - mid);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function buildCutHint(parts: {
  energy?: boolean;
  droppedFillers?: number;
  droppedStammers?: number;
  gapClamped?: boolean;
  wordFallback?: boolean;
}): string | undefined {
  const hints: string[] = [];
  if (parts.energy) hints.push("Energy-primary cut edges");
  if (parts.wordFallback) hints.push("Word timing fallback");
  if (parts.droppedFillers && parts.droppedFillers > 0) {
    hints.push(
      `${parts.droppedFillers} filler${parts.droppedFillers === 1 ? "" : "s"} removed`,
    );
  }
  if (parts.droppedStammers && parts.droppedStammers > 0) {
    hints.push("Stammer trimmed");
  }
  if (parts.gapClamped) hints.push("Pause gap clamped");
  return hints.length ? hints.join("; ") : undefined;
}

function groupCleanedWords(cleaned: TranscribeWord[]): TranscribeWord[][] {
  if (cleaned.length === 0) return [];
  const groups: TranscribeWord[][] = [];
  let bucket: TranscribeWord[] = [cleaned[0]!];
  for (let i = 1; i < cleaned.length; i++) {
    const prev = cleaned[i - 1]!;
    const cur = cleaned[i]!;
    if (cur.start - prev.end > SPLIT_GAP_SEC) {
      groups.push(bucket);
      bucket = [cur];
    } else {
      bucket.push(cur);
    }
  }
  groups.push(bucket);
  return groups;
}

function phraseBoundsFromWords(first: TranscribeWord, last: TranscribeWord) {
  const wordStart = Math.max(0, first.start - WORD_LEAD);
  const wordEnd = last.end + WORD_TAIL;
  return {
    s: Math.max(0, wordStart - LEAD),
    e: wordEnd + TAIL,
  };
}

function phraseBoundsFromEnergy(
  regions: EnergyRegion[],
  group: TranscribeWord[],
): { s: number; e: number; usedEnergy: boolean } {
  const firstR = regionForWordStart(regions, group[0]!.start);
  const lastR = regionForWordStart(regions, group[group.length - 1]!.start);
  if (!firstR || !lastR) {
    const wb = phraseBoundsFromWords(group[0]!, group[group.length - 1]!);
    return { ...wb, usedEnergy: false };
  }
  const lo = Math.min(firstR.startSec, lastR.startSec);
  const hi = Math.max(firstR.endSec, lastR.endSec);
  return {
    s: Math.max(0, lo - LEAD),
    e: hi + TAIL,
    usedEnergy: true,
  };
}

function assemblePhrases(
  groups: TranscribeWord[][],
  options: BuildPhrasesOptions,
  boundsFn: (
    group: TranscribeWord[],
  ) => { s: number; e: number; usedEnergy: boolean },
  cleanMeta: CleanWordsResult,
): PhraseEdl[] {
  const hookPhraseCount =
    options.hookPhraseCount ?? Math.min(3, groups.length);
  const phrases: PhraseEdl[] = [];

  groups.forEach((group, groupIndex) => {
    const { s, e, usedEnergy } = boundsFn(group);
    const text = group.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim();
    const id = `p${String(groupIndex + 1).padStart(2, "0")}`;
    const kind = phraseKind(groupIndex, hookPhraseCount, text);

    let gapAfter = 0.16;
    let gapClamped = false;
    if (groupIndex < groups.length - 1) {
      const nextGroup = groups[groupIndex + 1]!;
      const g = gapAfterBetween(
        group[group.length - 1]!.end,
        nextGroup[0]!.start,
        text,
      );
      gapAfter = g.gap;
      gapClamped = g.clamped;
    }

    const cutHint = buildCutHint({
      energy: usedEnergy,
      wordFallback: !usedEnergy,
      droppedFillers:
        groupIndex === 0 && cleanMeta.droppedFillers > 0
          ? cleanMeta.droppedFillers
          : undefined,
      droppedStammers:
        groupIndex === 0 && cleanMeta.droppedStammers > 0
          ? cleanMeta.droppedStammers
          : undefined,
      gapClamped,
    });

    phrases.push({
      id,
      src: options.takeId,
      s,
      e,
      gapAfter,
      text,
      words: [0, group.length],
      kind,
      approved: false,
      ...(cutHint ? { cutHint } : {}),
    });
  });

  return phrases;
}

/**
 * Energy-primary phrase EDL (reference §6–§7): RMS regions set cut edges; Whisper for text only.
 */
export function buildPhrasesFromEnergyTranscript(
  words: TranscribeWord[],
  regions: EnergyRegion[],
  options: BuildPhrasesOptions,
): PhraseEdl[] {
  const cleanMeta = cleanTranscriptWords(words);
  const groups = groupCleanedWords(cleanMeta.words);
  if (groups.length === 0) return [];
  return assemblePhrases(
    groups,
    options,
    (group) => phraseBoundsFromEnergy(regions, group),
    cleanMeta,
  );
}

/**
 * Word-timestamp phrase EDL fallback when energy PCM is unavailable.
 */
export function buildPhrasesFromTranscript(
  words: TranscribeWord[],
  options: BuildPhrasesOptions,
): PhraseEdl[] {
  const cleanMeta = cleanTranscriptWords(words);
  const groups = groupCleanedWords(cleanMeta.words);
  if (groups.length === 0) return [];
  return assemblePhrases(groups, options, (group) => {
    const wb = phraseBoundsFromWords(group[0]!, group[group.length - 1]!);
    return { ...wb, usedEnergy: false };
  }, cleanMeta);
}