import type { HouseReelProject, PhraseEdl } from "./houseReel.js";
import { phraseOutputSpans } from "./houseReel.js";

/** Reference §8.4 phrase edge timings (seconds). */
export const HOUSE_PHRASE_LEAD_SEC = 0.08;
export const HOUSE_PHRASE_TAIL_SEC = 0.12;

/** Default main-take quiet windows for room-tone bed (stage 1 profile). */
export const HOUSE_DEFAULT_QUIET_STRETCHES: Array<[number, number]> = [
  [0.15, 1.3],
];

export function houseWhooshEnabled(project: HouseReelProject): boolean {
  if (project.whooshEnabled != null) return project.whooshEnabled;
  return project.sfx?.whoosh ?? true;
}

/** Output-timeline cut times for whoosh SFX (phrase boundaries). */
export function houseWhooshCutTimes(phrases: PhraseEdl[]): number[] {
  const spans = phraseOutputSpans(phrases);
  if (spans.length <= 1) return [];
  return spans.slice(0, -1).map((s) => roundCut(s.outEnd));
}

function roundCut(sec: number): number {
  return Math.round(sec * 100) / 100;
}

export interface HouseVoiceAssemblyPhrase {
  id: string;
  takeId: string;
  s: number;
  e: number;
  outStart: number;
  outEnd: number;
  kind: PhraseEdl["kind"];
}

export function buildHouseVoiceAssemblyPhrases(
  phrases: PhraseEdl[],
): HouseVoiceAssemblyPhrase[] {
  const spans = phraseOutputSpans(phrases);
  return phrases.map((p, i) => ({
    id: p.id,
    takeId: p.src,
    s: p.s,
    e: p.e,
    outStart: spans[i]!.outStart,
    outEnd: spans[i]!.outEnd,
    kind: p.kind,
  }));
}

export function buildHouseVoiceAssemblyPayload(
  project: HouseReelProject,
  durationSec: number,
): {
  phrases: HouseVoiceAssemblyPhrase[];
  durationSec: number;
  whooshEnabled: boolean;
  cutTimes: number[];
  quietStretches: Array<[number, number]>;
} {
  const mainVoice = project.sources.voice.find((v) => v.id === "main");
  const quietStretches =
    mainVoice?.quietStretches ??
    (mainVoice?.quiet
      ? [mainVoice.quiet]
      : HOUSE_DEFAULT_QUIET_STRETCHES);

  return {
    phrases: buildHouseVoiceAssemblyPhrases(project.phrases),
    durationSec,
    whooshEnabled: houseWhooshEnabled(project),
    cutTimes: houseWhooshCutTimes(project.phrases),
    quietStretches,
  };
}