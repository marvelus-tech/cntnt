import type {
  HouseReelProject,
  PhraseEdl,
} from "@cntnt/edit-recipe";
import { phraseOutputSpans } from "@cntnt/edit-recipe";
import {
  cleanTranscriptWords,
} from "./phrasesFromTranscript.js";
import type { TranscribeWord } from "./transcribe.js";

type CaptionBlock = HouseReelProject["captions"][number];
type CaptionToken = CaptionBlock["lines"][number][number];
type HouseShot = HouseReelProject["shots"][number];

export const END_HOLD_SEC = 1.1;

const CONNECTOR_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "to",
  "of",
  "in",
  "on",
  "at",
  "as",
  "is",
  "isn't",
  "its",
  "it's",
  "your",
  "my",
  "with",
  "someone",
  "will",
  "well",
  "gonna",
  "for",
  "that",
  "this",
  "so",
  "i",
  "we",
  "you",
  "me",
  "be",
]);

const SWEAR_PATTERNS: Array<{ match: RegExp; censored: string }> = [
  { match: /\bshit\b/i, censored: "SH*T" },
  { match: /\bfuck\b/i, censored: "F*CK" },
  { match: /\bdamn\b/i, censored: "DAMN" },
];

export interface BuildCaptionPlanInput {
  phrases: PhraseEdl[];
  shots: HouseShot[];
  wordsByTake: Record<string, TranscribeWord[]>;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function phraseOutputEnd(
  phrases: PhraseEdl[],
  index: number,
): { t0: number; t1: number } {
  const spans = phraseOutputSpans(phrases);
  const p = phrases[index]!;
  const span = spans[index]!;
  return { t0: span.outStart, t1: round2(span.outEnd + p.gapAfter) };
}

export function outputTimelineDurationSec(phrases: PhraseEdl[]): number {
  if (phrases.length === 0) return END_HOLD_SEC;
  const last = phrases.length - 1;
  return round2(phraseOutputEnd(phrases, last).t1 + END_HOLD_SEC);
}

function wordsForPhrase(
  phrase: PhraseEdl,
  wordsByTake: Record<string, TranscribeWord[]>,
): TranscribeWord[] {
  const takeWords = wordsByTake[phrase.src] ?? [];
  return takeWords.filter(
    (w) => w.end > phrase.s - 0.02 && w.start < phrase.e + 0.02,
  );
}

function shotForPhrase(
  phraseId: string,
  outStart: number,
  shots: HouseShot[],
): HouseShot | undefined {
  const tagged = shots.find((s) => s.phraseIds?.includes(phraseId));
  if (tagged) return tagged;
  return shots.find((s) => s.t0 <= outStart + 0.02 && s.t1 > outStart);
}

function captionY(
  phrase: PhraseEdl,
  shot: HouseShot | undefined,
): number {
  if (phrase.kind === "hook") return 360;
  if (phrase.kind === "laugh") return 380;
  if (phrase.kind === "outro") return 370;
  if (shot?.type === "hook") return 350;
  if (shot?.type === "sr" || shot?.type === "card") return 250;
  if (shot?.type === "vid") return 300;
  return 250;
}

function needsCaptionBox(shot: HouseShot | undefined): boolean {
  if (!shot) return false;
  if (shot.type === "sr" || shot.type === "card") return true;
  if (shot.type === "vid" && (shot.scr ?? 0) >= 0.6) return true;
  if (shot.type === "hook") return false;
  return false;
}

function mapWordToOutput(
  wordStart: number,
  phrase: PhraseEdl,
  outStart: number,
  outEnd: number,
): number {
  const srcDur = Math.max(phrase.e - phrase.s, 0.05);
  const rel = Math.min(1, Math.max(0, (wordStart - phrase.s) / srcDur));
  return round2(outStart + rel * (outEnd - outStart));
}

function censorDisplay(text: string): string {
  let out = text;
  for (const { match, censored } of SWEAR_PATTERNS) {
    if (match.test(out)) {
      out = out.replace(match, censored);
    }
  }
  return out;
}

function isConnector(norm: string): boolean {
  return CONNECTOR_WORDS.has(norm.toLowerCase());
}

function tokenSize(
  kind: CaptionToken["kind"],
  punch: boolean,
): number {
  if (kind === "accent" || punch) return 240;
  if (kind === "I") return 108;
  return 152;
}

function layoutTokenKind(
  norm: string,
  index: number,
  punchIndex: number,
): CaptionToken["kind"] {
  if (index === punchIndex) return "accent";
  if (index === 0 || isConnector(norm)) return "I";
  return "B";
}

function displayForKind(
  raw: string,
  kind: CaptionToken["kind"],
): string {
  const censored = censorDisplay(raw);
  const stripped = censored.replace(/[.,!?;:]+$/g, "");
  const punct = censored.slice(stripped.length);
  if (kind === "I") {
    return `${stripped.toLowerCase()}${punct}`;
  }
  return `${stripped.toUpperCase()}${punct}`;
}

function chunkLines<T>(items: T[], maxPerLine: number): T[][] {
  const lines: T[][] = [];
  for (let i = 0; i < items.length; i += maxPerLine) {
    lines.push(items.slice(i, i + maxPerLine));
  }
  return lines.length > 0 ? lines : [[]];
}

function pickPunchIndex(tokens: TranscribeWord[]): number {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const norm = tokens[i]!.text.replace(/[^\w'-]/g, "").toLowerCase();
    if (norm.length >= 2 && !isConnector(norm)) return i;
  }
  return Math.max(0, tokens.length - 1);
}

export function buildCaptionPlan(input: BuildCaptionPlanInput): CaptionBlock[] {
  const { phrases, shots, wordsByTake } = input;
  const spans = phraseOutputSpans(phrases);
  const blocks: CaptionBlock[] = [];

  phrases.forEach((phrase, phraseIndex) => {
    const span = spans[phraseIndex]!;
    const words = wordsForPhrase(phrase, wordsByTake);
    const usable =
      words.length > 0
        ? words
        : phrase.text
            .split(/\s+/)
            .filter(Boolean)
            .map((text, i, arr) => {
              const srcDur = Math.max(phrase.e - phrase.s, 0.05);
              const step = srcDur / Math.max(arr.length, 1);
              const start = phrase.s + i * step;
              return { text, start, end: start + step * 0.9 };
            });

    if (usable.length === 0) return;

    const punchIndex = pickPunchIndex(usable);
    const shot = shotForPhrase(phrase.id, span.outStart, shots);
    const y = captionY(phrase, shot);
    const box = needsCaptionBox(shot);

    const rawTokens = usable.map((w, index) => {
      const norm = w.text.replace(/[^\w'-]/g, "");
      const kind = layoutTokenKind(norm, index, punchIndex);
      let at = mapWordToOutput(w.start, phrase, span.outStart, span.outEnd);
      if (phraseIndex === 0 && index === 0) {
        at = -0.3;
      }
      const color: CaptionToken["color"] =
        kind === "accent" ? "accent" : "cream";
      return {
        text: displayForKind(w.text, kind),
        at,
        kind,
        size: tokenSize(kind, index === punchIndex),
        color,
      } satisfies CaptionToken;
    });

    const lines = chunkLines(rawTokens, rawTokens.length <= 4 ? 4 : 3);
    const t0 = phraseIndex === 0 ? 0 : span.outStart;
    const t1 = round2(span.outEnd + 0.08);

    const role =
      phrase.kind === "hook" || shot?.type === "hook" ? "hook" : "body";
    blocks.push({
      t0,
      t1,
      y,
      box,
      role,
      lines,
    });
  });

  return blocks;
}

/** Align end card with voice tail + configurable hold (reference §7.1 END_HOLD, §10.5). */
export function refineEndCard(
  phrases: PhraseEdl[],
  draft?: HouseReelProject["endCard"],
): HouseReelProject["endCard"] {
  const total = outputTimelineDurationSec(phrases);
  const spans = phraseOutputSpans(phrases);
  const outroIdx = phrases.findIndex((p) => p.kind === "outro");
  const trailingOutro = outroIdx >= 0 && outroIdx === phrases.length - 1;

  let start: number;
  let hold = draft?.hold ?? END_HOLD_SEC;
  if (draft?.start != null) {
    start = draft.start;
  } else if (trailingOutro) {
    start = spans[outroIdx]!.outStart;
  } else {
    start = Math.max(0, total - hold);
  }
  start = Math.max(start, Math.max(0, total - hold));

  start = round2(Math.min(Math.max(start, 0), total - 0.25));

  hold = round2(Math.min(2.5, Math.max(0.5, total - start)));
  if (hold < 0.5) {
    hold = 0.5;
    start = round2(Math.max(0, total - hold));
  }

  return { start, hold };
}

export function cleanWordsByTake(
  transcribe: Array<{ takeId: string; words: TranscribeWord[] }>,
): Record<string, TranscribeWord[]> {
  const out: Record<string, TranscribeWord[]> = {};
  for (const row of transcribe) {
    out[row.takeId] = cleanTranscriptWords(row.words).words;
  }
  return out;
}