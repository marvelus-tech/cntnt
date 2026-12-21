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

function carryVisualLook(
  visual: NonNullable<EditRecipe["visual"]>,
  source: EditRecipe["visual"] | undefined,
): NonNullable<EditRecipe["visual"]> {
  if (!source) return visual;
  return {
    ...visual,
    ...(source.stylePack ? { stylePack: source.stylePack } : {}),
    ...(source.colorGrade ? { colorGrade: source.colorGrade } : {}),
    ...(source.accentColor ? { accentColor: source.accentColor } : {}),
  };
}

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

/** LLM/stub recipe layers that must not persist after house STT captions exist. */
const STALE_BRIEF_COMPOSITIONS = new Set<
  EditRecipe["textLayers"][number]["composition"]
>(["BottomCaption", "HookTypography", "TypewriterLine"]);

function kineticLayerFromCaptionBlock(
  block: HouseReelProject["captions"][number],
  index: number,
  brand: HouseReelProject["brand"],
  durationSec: number,
): Extract<
  EditRecipe["textLayers"][number],
  { composition: "HouseKineticCaption" }
> {
  return {
    id: index === 0 ? "hook-kinetic" : `house-kinetic-${index + 1}`,
    composition: "HouseKineticCaption",
    zIndex: 10 + index,
    startSec: Math.max(0, block.t0),
    endSec: Math.min(durationSec, block.t1),
    behindSubject: false,
    props: {
      words: kineticWordsFromCaptionBlock(block),
      color: brand.textColor ?? houseBrandColors.text,
      accentColor: brand.accent ?? houseBrandColors.accent,
      baseFontSize: block.lines[0]?.[0]?.size ?? 140,
      appearSec: 0.16,
    },
  };
}

function endCardLayer(
  end: NonNullable<HouseReelProject["endCard"]>,
  brand: HouseReelProject["brand"],
  durationSec: number,
): Extract<EditRecipe["textLayers"][number], { composition: "EndCard" }> {
  return {
    id: "end-card",
    composition: "EndCard",
    zIndex: 20,
    startSec: end.start,
    endSec: Math.min(durationSec, end.start + end.hold),
    behindSubject: false,
    props: {
      brandName: brand.name,
      handle: brand.handle,
      ...(brand.logo?.startsWith("https://")
        ? { logoUrl: brand.logo }
        : {}),
      textColor: brand.textColor ?? houseBrandColors.text,
      accentColor: brand.accent ?? houseBrandColors.accent,
      inkColor: brand.ink ?? houseBrandColors.ink,
    },
  };
}

function syncHouseTextLayers(
  recipe: EditRecipe,
  houseProject: HouseReelProject,
  durationSec: number,
): EditRecipe["textLayers"] {
  const brand = houseProject.brand;
  const captions = houseProject.captions;
  const end = houseProject.endCard;

  if (captions.length > 0) {
    const kineticLayers = captions.map((block, index) =>
      kineticLayerFromCaptionBlock(block, index, brand, durationSec),
    );
    const layers: EditRecipe["textLayers"] = [...kineticLayers];
    if (end) {
      layers.push(endCardLayer(end, brand, durationSec));
    }
    return layers;
  }

  const layers = recipe.textLayers.filter(
    (l) => !STALE_BRIEF_COMPOSITIONS.has(l.composition),
  );

  if (end) {
    const endIdx = layers.findIndex((l) => l.composition === "EndCard");
    const layer = endCardLayer(end, brand, durationSec);
    if (endIdx >= 0) {
      layers[endIdx] = layer;
    } else {
      layers.push(layer);
    }
  }

  return layers.length > 0 ? layers : recipe.textLayers;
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

export function housePathLooksLikeVideo(path: string): boolean {
  return /\.(mov|mp4|webm|m4v|avi|mkv)$/i.test(path);
}

function videoSourceFromPathMap(
  logicalPath: string,
  clipSourceUrls: Map<string, string>,
): string | undefined {
  const direct = clipSourceUrls.get(logicalPath);
  if (direct?.startsWith("https://")) return direct;
  const base = housePathBasename(logicalPath);
  for (const [path, url] of clipSourceUrls) {
    if (!url.startsWith("https://")) continue;
    if (path === logicalPath || housePathBasename(path) === base) {
      return url;
    }
  }
  return undefined;
}

export function videoSourceFromHouseClips(
  houseProject: HouseReelProject,
  clipSourceUrls?: Map<string, string>,
): EditRecipe["videoSource"] | undefined {
  if (!clipSourceUrls?.size) return undefined;
  const primaryPath = primaryHouseClipFile(houseProject);
  if (!primaryPath) return undefined;
  const url = videoSourceFromPathMap(primaryPath, clipSourceUrls);
  return url ? { url, inPointSec: 0 } : undefined;
}

/** Clip blob URL, or promoted voice track when Make reel ingests a lone video file. */
export function videoSourceFromHouseProject(
  houseProject: HouseReelProject,
  clipSourceUrls?: Map<string, string>,
): EditRecipe["videoSource"] | undefined {
  if (!clipSourceUrls?.size) return undefined;
  const fromClips = videoSourceFromHouseClips(houseProject, clipSourceUrls);
  if (fromClips) return fromClips;
  for (const voice of houseProject.sources.voice) {
    if (!housePathLooksLikeVideo(voice.file)) continue;
    const url = videoSourceFromPathMap(voice.file, clipSourceUrls);
    if (url) return { url, inPointSec: 0 };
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
    videoSourceFromHouseProject(houseProject, options?.clipSourceUrls) ??
    recipe.videoSource;
  const houseSourceUrls =
    options?.clipSourceUrls && options.clipSourceUrls.size > 0
      ? Object.fromEntries(options.clipSourceUrls.entries())
      : recipe.houseSourceUrls;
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
    ...(houseSourceUrls ? { houseSourceUrls } : {}),
    visual: carryVisualLook(
      recipe.visual?.preset === "soshl-house"
        ? recipe.visual
        : { preset: "soshl-house", grade: { ...houseGradeHints } },
      recipe.visual,
    ),
  });
}