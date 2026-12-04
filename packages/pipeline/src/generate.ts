import type {
  GenerateResult,
  GenerationBrief,
  InstagramOutput,
  PipelineContext,
  StylePack,
} from "./types.js";
import { retrieveTopK } from "./retrieve.js";
import { recipeFromSources } from "./recipe.js";

/**
 * Stub generator — no LLM call yet.
 * TODO: xAI Grok via server route; Zod-validated JSON; fallback model on 429.
 */
export async function generateInstagramCaption(
  ctx: PipelineContext,
): Promise<GenerateResult> {
  const retrieved = await retrieveTopK(ctx.chunks, ctx.brief, 8);
  const snippet = retrieved[0]?.text.slice(0, 120) ?? "your source material";

  const caption = buildStubCaption(ctx.stylePack, ctx.brief, snippet);
  const hashtagsBlock = buildHashtags(ctx.stylePack);

  const output: InstagramOutput = {
    platform: "instagram",
    caption,
    hashtagsBlock,
    charCount: caption.length + (hashtagsBlock ? hashtagsBlock.length + 2 : 0),
  };

  const recipeResult = await recipeFromSources(
    ctx.chunks,
    ctx.stylePack,
    ctx.brief,
    { durationSec: ctx.stylePack.video?.maxDurationSec ?? 12 },
  );

  return {
    runId: `run_${crypto.randomUUID().slice(0, 8)}`,
    model: recipeResult.model,
    outputs: [output],
    retrievalIds: retrieved.map((c) => c.id),
    stub: recipeResult.stub,
    recipe: recipeResult.recipe,
  };
}

function buildStubCaption(
  pack: StylePack,
  brief: GenerationBrief,
  snippet: string,
): string {
  const tone = pack.voice.tone.join(", ");
  const angle = brief.angle ?? "a clear takeaway";
  return (
    `[STUB — wire Grok in API] ` +
    `${pack.voice.pov === "we" ? "We" : "I"} shaped this caption in a ${tone} voice ` +
    `about ${angle}. Grounded snippet: “${snippet}…”. ` +
    `Edit before posting.`
  );
}

function buildHashtags(pack: StylePack): string {
  if (pack.platformRules.instagram.hashtagPolicy === "minimal") {
    return "#cntnt #instagram";
  }
  return "#cntnt #content #instagram";
}

export function enforceInstagramLimit(
  caption: string,
  maxChars: number,
): { text: string; truncated: boolean } {
  if (caption.length <= maxChars) {
    return { text: caption, truncated: false };
  }
  return {
    text: `${caption.slice(0, maxChars - 1)}…`,
    truncated: true,
  };
}