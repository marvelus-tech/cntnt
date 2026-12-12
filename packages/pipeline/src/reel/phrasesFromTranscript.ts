import type { PhraseEdl } from "@cntnt/edit-recipe";
import type { TranscribeWord } from "./transcribe.js";

const FILLER = new Set([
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
]);

const KEEP_REACTIONS = new Set(["mm-hmm", "mmhmm", "mhm", "mhmm", "hmm", "hm"]);

const STAMMER_SKIP = new Set(["and", "or", "to", "the", "a", "i"]);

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

function normalizeToken(text: string): string {
  return text.toLowerCase().replace(/[^\w'-]/g, "");
}

function dropFillersAndStammers(words: TranscribeWord[]): TranscribeWord[] {
  const out: TranscribeWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const norm = normalizeToken(w.text);
    if (!norm) continue;
    if (KEEP_REACTIONS.has(norm)) {
      out.push(w);
      continue;
    }
    if (FILLER.has(norm)) continue;
    const prev = out[out.length - 1];
    if (
      prev &&
      normalizeToken(prev.text) === norm &&
      !STAMMER_SKIP.has(norm)
    ) {
      continue;
    }
    out.push(w);
  }
  return out;
}

function gapAfterBetween(
  prevEnd: number,
  nextStart: number,
  prevText: string,
): number {
  const raw = Math.max(0, nextStart - prevEnd);
  let gap: number;
  if (raw > 0.55) {
    gap = 0.22;
  } else {
    gap = Math.min(0.35, Math.max(0.12, raw));
  }
  if (/[?.]$/.test(prevText.trim())) {
    gap = Math.max(gap, 0.26);
  }
  return gap;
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

/**
 * Build phrase EDL rows from word-level transcription (reference §7.3).
 */
export function buildPhrasesFromTranscript(
  words: TranscribeWord[],
  options: BuildPhrasesOptions,
): PhraseEdl[] {
  const cleaned = dropFillersAndStammers(words);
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

  const hookPhraseCount = options.hookPhraseCount ?? Math.min(3, groups.length);
  const phrases: PhraseEdl[] = [];

  groups.forEach((group, groupIndex) => {
    const first = group[0]!;
    const last = group[group.length - 1]!;
    const wordStart = Math.max(0, first.start - WORD_LEAD);
    const wordEnd = last.end + WORD_TAIL;
    const s = Math.max(0, wordStart - LEAD);
    const e = wordEnd + TAIL;
    const text = group.map((w) => w.text).join(" ").replace(/\s+/g, " ").trim();
    const wordIndices: [number, number] = [0, group.length];
    const id = `p${String(groupIndex + 1).padStart(2, "0")}`;
    const kind = phraseKind(groupIndex, hookPhraseCount, text);

    let gapAfter = 0.16;
    if (groupIndex < groups.length - 1) {
      const nextGroup = groups[groupIndex + 1]!;
      gapAfter = gapAfterBetween(e, nextGroup[0]!.start, text);
    }

    phrases.push({
      id,
      src: options.takeId,
      s,
      e,
      gapAfter,
      text,
      words: wordIndices,
      kind,
      approved: false,
    });
  });

  return phrases;
}