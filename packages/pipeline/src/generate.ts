import type {
  GenerateResult,
  GenerationBrief,
  InstagramOutput,
  PipelineContext,
  RetrievalSnippet,
  StylePack,
  TokenUsage,
} from "./types.js";
import { retrieveTopK } from "./retrieve.js";
import { recipeFromSources, type RecipeGenerateOptions } from "./recipe.js";
import { resolveXaiChatModel } from "./xaiModels.js";

export type CaptionGenerateOptions = RecipeGenerateOptions;

/**
 * Generate Instagram caption + EditRecipe from embedded chunks.
 * Calls Grok when xaiApiKey is set; otherwise returns a deterministic offline sample.
 */
export async function generateInstagramCaption(
  ctx: PipelineContext,
  options: CaptionGenerateOptions = {},
): Promise<GenerateResult> {
  const retrieved = await retrieveTopK(ctx.chunks, ctx.brief, 8);
  const snippet = retrieved[0]?.text.slice(0, 120) ?? "your source material";

  let caption: string;
  let hashtagsBlock: string;
  let model: string;
  let stub: boolean;
  let usage: import("./types.js").TokenUsage | undefined;

  if (options.xaiApiKey) {
    try {
      const grok = await grokInstagramCaption(
        options.xaiApiKey,
        ctx.stylePack,
        ctx.brief,
        retrieved.map((c) => c.text).join("\n"),
      );
      caption = grok.caption;
      hashtagsBlock = grok.hashtagsBlock;
      model = resolveXaiChatModel();
      stub = false;
      usage = grok.usage;
    } catch {
      caption = buildOfflineCaption(ctx.stylePack, ctx.brief, snippet);
      hashtagsBlock = buildHashtags(ctx.stylePack);
      model = "stub/no-llm";
      stub = true;
    }
  } else {
    caption = buildOfflineCaption(ctx.stylePack, ctx.brief, snippet);
    hashtagsBlock = buildHashtags(ctx.stylePack);
    model = "stub/no-llm";
    stub = true;
  }

  const limited = enforceInstagramLimit(
    caption,
    ctx.stylePack.platformRules.instagram.maxCaptionChars,
  );

  const output: InstagramOutput = {
    platform: "instagram",
    caption: limited.text,
    hashtagsBlock,
    charCount:
      limited.text.length + (hashtagsBlock ? hashtagsBlock.length + 2 : 0),
  };

  const recipeResult = await recipeFromSources(
    ctx.chunks,
    ctx.stylePack,
    ctx.brief,
    options,
  );

  const retrievalSnippets: RetrievalSnippet[] = retrieved.slice(0, 5).map(
    (chunk) => ({
      chunkId: chunk.id,
      sourceName:
        ctx.documentNames?.[chunk.sourceId] ?? chunk.sourceId,
      text: chunk.text.slice(0, 280),
    }),
  );

  return {
    runId: `run_${crypto.randomUUID().slice(0, 8)}`,
    model: stub ? recipeResult.model : model,
    outputs: [output],
    retrievalIds: retrieved.map((c) => c.id),
    retrievalSnippets,
    stub: stub || recipeResult.stub,
    recipe: recipeResult.recipe,
    usage: sumTokenUsage(usage, recipeResult.usage),
  };
}

/** Merge caption + recipe Grok usage for billing and usage_events. */
export function sumTokenUsage(
  a?: TokenUsage,
  b?: TokenUsage,
): TokenUsage | undefined {
  if (!a && !b) return undefined;
  const inputTokens = (a?.inputTokens ?? 0) + (b?.inputTokens ?? 0);
  const outputTokens = (a?.outputTokens ?? 0) + (b?.outputTokens ?? 0);
  const latencyMs = (a?.latencyMs ?? 0) + (b?.latencyMs ?? 0);
  return {
    inputTokens,
    outputTokens,
    ...(latencyMs > 0 ? { latencyMs } : {}),
  };
}

function buildOfflineCaption(
  pack: StylePack,
  brief: GenerationBrief,
  snippet: string,
): string {
  const tone = pack.voice.tone.join(", ");
  const angle = brief.angle ?? "a clear takeaway";
  return (
    `${pack.voice.pov === "we" ? "We" : "I"} shaped this caption in a ${tone} voice ` +
    `about ${angle}. Grounded in your sources: "${snippet}…". ` +
    `Edit before posting.`
  );
}

function buildHashtags(pack: StylePack): string {
  if (pack.platformRules.instagram.hashtagPolicy === "minimal") {
    return "#r33l #instagram";
  }
  return "#r33l #content #instagram";
}

async function grokInstagramCaption(
  apiKey: string,
  pack: StylePack,
  brief: GenerationBrief,
  context: string,
): Promise<{
  caption: string;
  hashtagsBlock: string;
  usage: import("./types.js").TokenUsage;
}> {
  const started = Date.now();
  const maxChars = pack.platformRules.instagram.maxCaptionChars;
  const system = `You write Instagram captions as JSON only: { "caption": string, "hashtagsBlock": string }.
Rules: max ${maxChars} chars for caption body; tone ${pack.voice.tone.join(", ")}; POV ${pack.voice.pov}; no banned words: ${pack.banned.join(", ")}.
Hashtag policy: ${pack.platformRules.instagram.hashtagPolicy}. No markdown fences.`;
  const user = JSON.stringify({
    brief,
    context: context.slice(0, 6000),
    examples: pack.examples?.slice(0, 2),
  });

  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: resolveXaiChatModel(),
      temperature: 0.5,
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
      total_tokens?: number;
    };
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty grok response");
  const parsed = JSON.parse(content) as {
    caption?: string;
    hashtagsBlock?: string;
  };
  if (!parsed.caption?.trim()) throw new Error("missing caption");
  const inputTokens = body.usage?.prompt_tokens ?? 0;
  const outputTokens = body.usage?.completion_tokens ?? 0;
  return {
    caption: parsed.caption.trim(),
    hashtagsBlock: (parsed.hashtagsBlock ?? buildHashtags(pack)).trim(),
    usage: {
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - started,
    },
  };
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