import {
  houseGradeHints,
  parseEditRecipe,
  phraseOutputSpans,
  type EditRecipe,
  type HouseReelProject,
  type PhraseEdl,
} from "@cntnt/edit-recipe";

function durationFromPhrases(phrases: PhraseEdl[]): number {
  const spans = phraseOutputSpans(phrases);
  if (spans.length === 0) return 12;
  const last = spans[spans.length - 1]!;
  return Math.ceil(last.outEnd + 1.1);
}

export function mergeHouseProjectIntoRecipe(
  recipe: EditRecipe,
  houseProject: HouseReelProject,
): EditRecipe {
  const minDuration = durationFromPhrases(houseProject.phrases);
  return parseEditRecipe({
    ...recipe,
    renderPreset: "soshl-house",
    houseProject,
    durationSec: Math.max(recipe.durationSec, minDuration),
    visual:
      recipe.visual?.preset === "soshl-house"
        ? recipe.visual
        : { preset: "soshl-house", grade: { ...houseGradeHints } },
  });
}