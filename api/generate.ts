import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import {
  chunkDocument,
  embedChunks,
  ingest,
  recipeFromSources,
  type GenerationBrief,
  type StylePack,
} from "@cntnt/pipeline";

interface GenerateBody {
  mode?: "caption" | "recipe";
  documents?: Array<{ name: string; text: string; mime?: string }>;
  stylePack: StylePack;
  brief?: GenerationBrief;
  recipe?: unknown;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const body = req.body as GenerateBody;
  if (!body.stylePack) {
    res.status(400).json({ error: "stylePack required" });
    return;
  }

  if (body.mode === "recipe" && body.recipe) {
    try {
      const recipe = parseEditRecipe(body.recipe);
      res.status(200).json({ recipe, stub: false });
      return;
    } catch (e) {
      res.status(400).json({
        error: e instanceof Error ? e.message : "Invalid recipe JSON",
      });
      return;
    }
  }

  const docs = body.documents ?? [];
  if (docs.length === 0) {
    res.status(400).json({
      error: "documents required for generation",
      stub: true,
    });
    return;
  }

  const ingested = await Promise.all(
    docs.map((d) =>
      ingest({
        name: d.name,
        mime: d.mime ?? "text/plain",
        bytes: new TextEncoder().encode(d.text),
      }),
    ),
  );
  const chunks = ingested.flatMap((doc) => chunkDocument(doc));
  const embedded = await embedChunks(chunks);
  const recipeResult = await recipeFromSources(
    embedded,
    body.stylePack,
    body.brief ?? {},
    {
      xaiApiKey: process.env.XAI_API_KEY,
      durationSec: body.stylePack.video?.maxDurationSec ?? 12,
    },
  );

  res.status(200).json({
    recipe: recipeResult.recipe,
    model: recipeResult.model,
    stub: recipeResult.stub,
    retrievalIds: recipeResult.retrievalIds,
  });
}