import { parseEditRecipe, type EditRecipe } from "@cntnt/edit-recipe";
import type { EmbeddedChunk, GenerationBrief, StylePack } from "./types.js";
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
      const recipe = await grokEditRecipe(
        options.xaiApiKey,
        stylePack,
        brief,
        retrieved.map((c) => c.text).join("\n"),
        options.durationSec ?? 12,
      );
      return {
        recipe,
        model: "grok-3-latest",
        stub: false,
        retrievalIds: retrieved.map((c) => c.id),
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
  const hookTypography = video?.hookTypography;
  return parseEditRecipe({
    schemaVersion: "1.0.0",
    title: "Generated preview",
    exportPreset: "instagram_reel_1080x1920",
    fps: 30,
    durationSec,
    width: 1080,
    height: 1920,
    stylePackId: pack.id,
    textLayers: [
      {
        id: "hook-1",
        composition: "HookTypography",
        zIndex: 10,
        startSec: 0,
        endSec: Math.min(4, durationSec),
        props: {
          text: hookText.toUpperCase().slice(0, 40),
          tiltDeg: hookTypography?.tiltDeg ?? -4,
          color: hookTypography?.color ?? "#F5F0E6",
          fontSize: hookTypography?.fontSize ?? 88,
        },
      },
      {
        id: "cap-1",
        composition: "BottomCaption",
        zIndex: 12,
        startSec: 1,
        endSec: durationSec,
        props: {
          text: briefFallbackCaption(hookText),
          highlightWord: pack.video?.caption?.highlightColor ? "reel" : undefined,
          highlightColor: pack.video?.caption?.highlightColor ?? "#FFE566",
          color: "#FFFFFF",
        },
      },
    ],
    audio: {
      preset: pack.video?.audioPreset ?? "reel_hook_v1",
    },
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
): Promise<EditRecipe> {
  const system = `You output only valid JSON matching EditRecipe schema 1.0.0 for instagram_reel_1080x1920. durationSec=${durationSec}, width 1080, height 1920, fps 30. Use compositions HookTypography, TypewriterLine, or BottomCaption. Respect style pack video constraints.`;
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
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty grok response");
  return parseEditRecipe(JSON.parse(content));
}