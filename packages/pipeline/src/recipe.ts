import {
  HOUSE_VISUAL_PRESET,
  houseBrandColors,
  houseGradeHints,
  parseEditRecipe,
  type EditRecipe,
} from "@cntnt/edit-recipe";
import type {
  EmbeddedChunk,
  GenerationBrief,
  StylePack,
  TokenUsage,
} from "./types.js";
import { retrieveTopK } from "./retrieve.js";

export interface RecipeGenerateOptions {
  xaiApiKey?: string;
  durationSec?: number;
}

export interface RecipeGenerateResult {
  recipe: EditRecipe;
  model: string;
  stub: boolean;
  retrievalIds: string[];
  usage?: TokenUsage;
}

/**
 * Build a validated EditRecipe from sources + brief.
 * Calls Grok when xaiApiKey is set; otherwise returns a deterministic stub.
 */
export async function recipeFromSources(
  chunks: EmbeddedChunk[],
  stylePack: StylePack,
  brief: GenerationBrief,
  options: RecipeGenerateOptions = {},
): Promise<RecipeGenerateResult> {
  const retrieved = await retrieveTopK(chunks, brief, 6);
  const hookText =
    brief.angle?.slice(0, 80) ||
    retrieved[0]?.text.slice(0, 72) ||
    "Your hook in the first second";

  if (options.xaiApiKey) {
    try {
      const grok = await grokEditRecipe(
        options.xaiApiKey,
        stylePack,
        brief,
        retrieved.map((c) => c.text).join("\n"),
        options.durationSec ?? 12,
      );
      return {
        recipe: grok.recipe,
        model: "grok-3-latest",
        stub: false,
        retrievalIds: retrieved.map((c) => c.id),
        usage: grok.usage,
      };
    } catch {
      /* fall through to stub */
    }
  }

  const recipe = stubEditRecipe(stylePack, hookText, options.durationSec ?? 12);
  return {
    recipe,
    model: "stub/no-llm",
    stub: true,
    retrievalIds: retrieved.map((c) => c.id),
  };
}

function stubEditRecipe(
  pack: StylePack,
  hookText: string,
  durationSec: number,
): EditRecipe {
  const video = pack.video;
  const visualPreset = video?.visualPreset ?? HOUSE_VISUAL_PRESET;
  const brand = video?.defaultBrand;
  const hookWords = kineticWordsFromHook(hookText);
  const endStart = Math.max(durationSec - 2, 0);
  const useHouse = visualPreset === HOUSE_VISUAL_PRESET;

  const textLayers: EditRecipe["textLayers"] = useHouse
    ? [
        {
          id: "hook-kinetic",
          composition: "HouseKineticCaption",
          zIndex: 10,
          startSec: 0,
          endSec: Math.min(4.5, durationSec),
          behindSubject: false,
          props: {
            words: hookWords,
            color: houseBrandColors.text,
            accentColor: houseBrandColors.accent,
            baseFontSize: video?.hookTypography?.fontSize ?? 120,
            appearSec: 0.16,
          },
        },
        {
          id: "cap-1",
          composition: "BottomCaption",
          zIndex: 12,
          startSec: 1,
          endSec: Math.max(endStart, 1.5),
          behindSubject: false,
          props: {
            text: briefFallbackCaption(hookText),
            highlightWord: "reel",
            highlightColor:
              pack.video?.caption?.highlightColor ?? houseBrandColors.accent,
            color: houseBrandColors.text,
          },
        },
        {
          id: "end-card",
          composition: "EndCard",
          zIndex: 20,
          startSec: endStart,
          endSec: durationSec,
          behindSubject: false,
          props: {
            brandName: brand?.name ?? "Your brand",
            handle: brand?.handle ?? "@handle",
            logoUrl: brand?.logo,
            textColor: houseBrandColors.text,
            accentColor: houseBrandColors.accent,
            inkColor: houseBrandColors.ink,
          },
        },
      ]
    : [
        {
          id: "hook-1",
          composition: "HookTypography",
          zIndex: 10,
          startSec: 0,
          endSec: Math.min(4, durationSec),
          behindSubject: false,
          props: {
            text: hookText.toUpperCase().slice(0, 40),
            tiltDeg: video?.hookTypography?.tiltDeg ?? -4,
            color: video?.hookTypography?.color ?? houseBrandColors.text,
            fontSize: video?.hookTypography?.fontSize ?? 88,
          },
        },
        {
          id: "cap-1",
          composition: "BottomCaption",
          zIndex: 12,
          startSec: 1,
          endSec: durationSec,
          behindSubject: false,
          props: {
            text: briefFallbackCaption(hookText),
            highlightWord: "reel",
            highlightColor:
              pack.video?.caption?.highlightColor ?? houseBrandColors.accent,
            color: houseBrandColors.text,
          },
        },
      ];

  return parseEditRecipe({
    schemaVersion: "1.0.0",
    title: "Generated preview",
    exportPreset: "instagram_reel_1080x1920",
    fps: 30,
    durationSec,
    width: 1080,
    height: 1920,
    stylePackId: pack.id,
    visual: useHouse
      ? {
          preset: HOUSE_VISUAL_PRESET,
          grade: { ...houseGradeHints },
        }
      : { preset: "legacy" },
    textLayers,
    audio: {
      preset: pack.video?.audioPreset ?? "reel_hook_v1",
    },
  });
}

function kineticWordsFromHook(hook: string): Array<{
  text: string;
  kind: "sans" | "serif" | "punch";
}> {
  const tokens = hook
    .replace(/[^\w\s'-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  if (tokens.length === 0) {
    return [
      { text: "your", kind: "serif" },
      { text: "hook", kind: "sans" },
      { text: "here", kind: "punch" },
    ];
  }
  return tokens.map((word, index) => {
    if (index === tokens.length - 1) {
      return { text: word, kind: "punch" as const };
    }
    return {
      text: word,
      kind: (index % 2 === 0 ? "serif" : "sans") as "serif" | "sans",
    };
  });
}

function briefFallbackCaption(hook: string): string {
  return `Turn "${hook.slice(0, 48)}" into a reel that matches your brand`;
}

async function grokEditRecipe(
  apiKey: string,
  pack: StylePack,
  brief: GenerationBrief,
  context: string,
  durationSec: number,
): Promise<{ recipe: EditRecipe; usage: TokenUsage }> {
  const started = Date.now();
  const system = `You output only valid JSON matching EditRecipe schema 1.0.0 for instagram_reel_1080x1920. durationSec=${durationSec}, width 1080, height 1920, fps 30. Default visual preset soshl-house: cream #EFEAD8, accent #C8F55A, ink #10110E. Prefer HouseKineticCaption (word kinetic, Inter Black + Instrument Serif Italic) and EndCard (logo, name, handle). Also HookTypography, TypewriterLine, BottomCaption. Include visual.grade hints when using soshl-house. Respect style pack video constraints.`;
  const user = JSON.stringify({
    stylePack: pack,
    brief,
    context: context.slice(0, 4000),
  });

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "grok-3-latest",
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    throw new Error(`xAI ${res.status}`);
  }
  const body = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
    };
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty grok response");
  const inputTokens = body.usage?.prompt_tokens ?? 0;
  const outputTokens = body.usage?.completion_tokens ?? 0;
  return {
    recipe: parseEditRecipe(JSON.parse(content)),
    usage: {
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - started,
    },
  };
}