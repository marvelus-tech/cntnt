import {
  houseBrandColors,
  houseGradeHints,
  parseEditRecipe,
  phraseOutputSpans,
  type EditRecipe,
  type HouseReelProject,
  type PhraseEdl,
} from "@cntnt/edit-recipe";
import { MAX_EXPORT_SECONDS } from "../studioLimits.js";

function durationFromPhrases(phrases: PhraseEdl[]): number {
  const spans = phraseOutputSpans(phrases);
  if (spans.length === 0) return 12;
  const last = spans[spans.length - 1]!;
  return Math.ceil(last.outEnd + 1.1);
}

function kineticWordsFromCaptionBlock(
  block: HouseReelProject["captions"][number],
): Array<{ text: string; kind: "sans" | "serif" | "punch" }> {
  const flat = block.lines.flat();
  return flat.map((token) => {
    if (token.kind === "accent") {
      return { text: token.text, kind: "punch" as const };
    }
    if (token.kind === "I") {
      return { text: token.text, kind: "serif" as const };
    }
    return { text: token.text, kind: "sans" as const };
  });
}

function syncHouseTextLayers(
  recipe: EditRecipe,
  houseProject: HouseReelProject,
  durationSec: number,
): EditRecipe["textLayers"] {
  const brand = houseProject.brand;
  let layers = [...recipe.textLayers];

  const hookCaption = houseProject.captions[0];
  if (hookCaption) {
    const hookIdx = layers.findIndex(
      (l) => l.composition === "HouseKineticCaption",
    );
    const hookLayer = {
      id: "hook-kinetic",
      composition: "HouseKineticCaption" as const,
      zIndex: 10,
      startSec: Math.max(0, hookCaption.t0),
      endSec: Math.min(durationSec, hookCaption.t1),
      behindSubject: false,
      props: {
        words: kineticWordsFromCaptionBlock(hookCaption),
        color: brand.textColor ?? houseBrandColors.text,
        accentColor: brand.accent ?? houseBrandColors.accent,
        baseFontSize: hookCaption.lines[0]?.[0]?.size ?? 140,
        appearSec: 0.16,
      },
    };
    if (hookIdx >= 0) {
      layers[hookIdx] = { ...layers[hookIdx]!, ...hookLayer };
    } else {
      layers = [hookLayer, ...layers];
    }
  }

  const end = houseProject.endCard;
  if (end) {
    const endIdx = layers.findIndex((l) => l.composition === "EndCard");
    const endLayer = {
      id: "end-card",
      composition: "EndCard" as const,
      zIndex: 20,
      startSec: end.start,
      endSec: Math.min(durationSec, end.start + end.hold),
      behindSubject: false,
      props: {
        brandName: brand.name,
        handle: brand.handle,
        logo: brand.logo,
        textColor: brand.textColor ?? houseBrandColors.text,
        accentColor: brand.accent ?? houseBrandColors.accent,
        inkColor: brand.ink ?? houseBrandColors.ink,
      },
    };
    if (endIdx >= 0) {
      layers[endIdx] = { ...layers[endIdx]!, ...endLayer };
    } else {
      layers.push(endLayer);
    }
  }

  return layers;
}

function housePathBasename(path: string): string {
  return path.replace(/^.*\//, "");
}

/** First screen b-roll clip, else first clip — matches Studio preview expectation. */
export function primaryHouseClipFile(
  houseProject: HouseReelProject,
): string | undefined {
  const clips = houseProject.sources.clips;
  if (clips.length === 0) return undefined;
  const preferred = clips.find((c) => c.kind === "screen") ?? clips[0]!;
  return preferred.file;
}

export function videoSourceFromHouseClips(
  houseProject: HouseReelProject,
  clipSourceUrls?: Map<string, string>,
): EditRecipe["videoSource"] | undefined {
  if (!clipSourceUrls?.size) return undefined;
  const primaryPath = primaryHouseClipFile(houseProject);
  if (!primaryPath) return undefined;
  const direct = clipSourceUrls.get(primaryPath);
  if (direct?.startsWith("https://")) {
    return { url: direct, inPointSec: 0 };
  }
  const base = housePathBasename(primaryPath);
  for (const [path, url] of clipSourceUrls) {
    if (!url.startsWith("https://")) continue;
    if (path === primaryPath || housePathBasename(path) === base) {
      return { url, inPointSec: 0 };
    }
  }
  return undefined;
}

export function mergeHouseProjectIntoRecipe(
  recipe: EditRecipe,
  houseProject: HouseReelProject,
  options?: { clipSourceUrls?: Map<string, string> },
): EditRecipe {
  const minDuration = durationFromPhrases(houseProject.phrases);
  const durationSec = Math.min(
    Math.max(recipe.durationSec, minDuration),
    MAX_EXPORT_SECONDS,
  );
  const textLayers = syncHouseTextLayers(recipe, houseProject, durationSec);
  const exportTier = houseProject.exportProfile?.tier ?? "master";
  const videoSource =
    videoSourceFromHouseClips(houseProject, options?.clipSourceUrls) ??
    recipe.videoSource;
  return parseEditRecipe({
    ...recipe,
    renderPreset: "soshl-house",
    houseProject: {
      ...houseProject,
      exportProfile: houseProject.exportProfile ?? { tier: "master" },
    },
    houseExportTier: exportTier,
    durationSec,
    textLayers,
    ...(videoSource ? { videoSource } : {}),
    visual:
      recipe.visual?.preset === "soshl-house"
        ? recipe.visual
        : { preset: "soshl-house", grade: { ...houseGradeHints } },
  });
}