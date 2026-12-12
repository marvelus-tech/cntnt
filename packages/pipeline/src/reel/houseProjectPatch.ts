import {
  houseWhooshCutTimes,
  parseEditRecipe,
  parseHouseReelProject,
  phraseOutputSpans,
  type EditRecipe,
  type HouseExportTier,
  type HouseReelProject,
  type PhraseEdl,
} from "@cntnt/edit-recipe";
import { buildCutListFromPhrases, type CutListRow } from "./cutList.js";
import { attachHouseReviewArtifacts } from "./houseReviewArtifacts.js";
import { mergeHouseProjectIntoRecipe } from "./mergeHouseRecipe.js";

export interface HouseProjectPersistInput {
  recipe: EditRecipe;
  phrases?: PhraseEdl[];
  phraseOrder?: string[];
  cutListApproved?: boolean;
  whooshEnabled?: boolean;
  endCard?: HouseReelProject["endCard"];
  exportTier?: HouseExportTier;
}

export interface HouseProjectPersistResult {
  recipe: EditRecipe;
  houseProject: HouseReelProject;
  cutList: CutListRow[];
}

function reorderPhrasesByIds(
  phrases: PhraseEdl[],
  phraseOrder: string[],
): PhraseEdl[] {
  const byId = new Map(phrases.map((p) => [p.id, p]));
  const ordered: PhraseEdl[] = [];
  for (const id of phraseOrder) {
    const row = byId.get(id);
    if (row) {
      ordered.push(row);
      byId.delete(id);
    }
  }
  for (const rest of byId.values()) {
    ordered.push(rest);
  }
  return ordered;
}

/** Apply Studio edits without re-running ingest/transcribe. */
export function persistHouseProjectEdits(
  input: HouseProjectPersistInput,
): HouseProjectPersistResult {
  const base = input.recipe.houseProject;
  if (!base) {
    throw new Error("Recipe has no houseProject to persist");
  }

  let phrases = input.phrases ?? base.phrases;
  if (input.phraseOrder?.length) {
    phrases = reorderPhrasesByIds(phrases, input.phraseOrder);
  }

  const whooshEnabled = input.whooshEnabled ?? base.whooshEnabled ?? true;
  const exportTier =
    input.exportTier ?? base.exportProfile?.tier ?? ("master" as const);
  const houseProject = parseHouseReelProject({
    ...base,
    phrases,
    whooshEnabled,
    endCard: input.endCard ?? base.endCard,
    exportProfile: { tier: exportTier },
    sfx: {
      whoosh: whooshEnabled,
      cuts: houseWhooshCutTimes(phrases),
    },
    cutListApproved: input.cutListApproved ?? base.cutListApproved,
  });

  let recipe = mergeHouseProjectIntoRecipe(
    parseEditRecipe({ ...input.recipe }),
    houseProject,
  );
  const enriched = attachHouseReviewArtifacts(houseProject, {
    width: recipe.width,
    height: recipe.height,
    fps: recipe.fps,
    durationSec: recipe.durationSec,
  });
  recipe = mergeHouseProjectIntoRecipe(recipe, enriched);
  const cutList = buildCutListFromPhrases(enriched.phrases);

  return { recipe, houseProject: enriched, cutList };
}

/** Move one phrase up/down in the cut list. */
export function movePhraseInOrder(
  phrases: PhraseEdl[],
  phraseId: string,
  direction: "up" | "down",
): PhraseEdl[] {
  const idx = phrases.findIndex((p) => p.id === phraseId);
  if (idx < 0) return phrases;
  const swap = direction === "up" ? idx - 1 : idx + 1;
  if (swap < 0 || swap >= phrases.length) return phrases;
  const next = [...phrases];
  const tmp = next[idx]!;
  next[idx] = next[swap]!;
  next[swap] = tmp;
  return next;
}

export function phraseTimelineSummary(phrases: PhraseEdl[]): string {
  const spans = phraseOutputSpans(phrases);
  if (spans.length === 0) return "0s";
  const last = spans[spans.length - 1]!;
  return `${last.outEnd.toFixed(1)}s`;
}