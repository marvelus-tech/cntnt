import type { HouseReelProject } from "@cntnt/edit-recipe";
import type { TranscribeWord } from "../reel/transcribe.js";

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9']/g, "")
    .trim();
}

export function captionDisplayTokens(
  captions: HouseReelProject["captions"],
): string[] {
  const tokens: string[] = [];
  for (const block of captions) {
    for (const line of block.lines) {
      for (const token of line) {
        const n = normalizeToken(token.text);
        if (n) tokens.push(n);
      }
    }
  }
  return tokens;
}

export function transcriptTokens(
  wordsByTake: Record<string, TranscribeWord[]>,
): string[] {
  const tokens: string[] = [];
  for (const words of Object.values(wordsByTake)) {
    for (const w of words) {
      const n = normalizeToken(w.text);
      if (n) tokens.push(n);
    }
  }
  return tokens;
}

/** Reject when on-screen text is only the marketing brief vocabulary hint. */
export function isBriefVocabularyOnly(
  captionTokens: string[],
  vocabularyHint?: string,
): boolean {
  if (!vocabularyHint?.trim() || captionTokens.length === 0) return false;
  const hintTokens = vocabularyHint
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
  if (hintTokens.length < 3) return false;
  const captionSubsetOfHint = captionTokens.every((t) => hintTokens.includes(t));
  // Brief stub: on-screen text is only a slice of the marketing hint, not transcript.
  return captionSubsetOfHint && captionTokens.length >= 3;
}

export function evaluateCaptionGate(input: {
  captions: HouseReelProject["captions"];
  wordsByTake: Record<string, TranscribeWord[]>;
  vocabularyHint?: string;
  /** Phrase display `text` fallback when captions omit tokens. */
  phraseTexts?: string[];
}): { pass: boolean; failures: string[] } {
  const failures: string[] = [];
  let captionTokens = captionDisplayTokens(input.captions);
  if (captionTokens.length === 0 && input.phraseTexts?.length) {
    captionTokens = input.phraseTexts
      .join(" ")
      .split(/\s+/)
      .map(normalizeToken)
      .filter(Boolean);
  }
  const transcript = transcriptTokens(input.wordsByTake);

  if (captionTokens.length === 0) {
    failures.push("captions: no display tokens");
  }
  if (transcript.length === 0) {
    failures.push("captions: empty transcript reference");
  }

  if (isBriefVocabularyOnly(captionTokens, input.vocabularyHint)) {
    failures.push("captions: text matches vocabularyHint only (stub path)");
  }

  if (captionTokens.length > 0 && transcript.length > 0) {
    const captionSet = new Set(captionTokens);
    const transcriptSet = new Set(transcript);
    const overlap = captionTokens.filter((t) => transcriptSet.has(t)).length;
    const overlapRatio = overlap / captionTokens.length;
    if (overlapRatio < 0.5) {
      failures.push(
        `captions: only ${Math.round(overlapRatio * 100)}% tokens overlap transcript`,
      );
    }
    const orphanCaptions = captionTokens.filter((t) => !transcriptSet.has(t));
    if (orphanCaptions.length > captionTokens.length * 0.6) {
      failures.push("captions: majority of tokens not in transcript");
    }
    void captionSet;
  }

  return { pass: failures.length === 0, failures };
}