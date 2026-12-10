import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import {
  chunkDocument,
  embedChunks,
  generateInstagramCaption,
  ingest,
  type GenerationBrief,
  type InstagramOutput,
  type StylePack,
} from "@cntnt/pipeline";
import { parseSessionCookie } from "./_lib/authSession.js";
import { appendRun } from "./_lib/runHistory.js";

interface GenerateBody {
  mode?: "caption" | "recipe";
  modes?: Array<"caption" | "recipe">;
  documents?: Array<{
    name: string;
    text?: string;
    base64?: string;
    mime?: string;
  }>;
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
      error: "Add at least one text file",
      stub: true,
    });
    return;
  }

  const ingested = await Promise.all(
    docs.map((d) => {
      let bytes: Uint8Array;
      if (d.base64) {
        bytes = new Uint8Array(Buffer.from(d.base64, "base64"));
      } else {
        bytes = new TextEncoder().encode(d.text ?? "");
      }
      return ingest({
        name: d.name,
        mime: d.mime ?? "text/plain",
        bytes,
      });
    }),
  );
  const documentNames = Object.fromEntries(
    ingested.map((doc) => [doc.id, doc.name]),
  );
  const chunks = ingested.flatMap((doc) => chunkDocument(doc));
  const embedded = await embedChunks(chunks);

  const result = await generateInstagramCaption(
    {
      projectId: `api_${Date.now()}`,
      stylePack: body.stylePack,
      brief: body.brief ?? {},
      chunks: embedded,
      documentNames,
    },
    {
      xaiApiKey: process.env.XAI_API_KEY,
      durationSec: body.stylePack.video?.maxDurationSec ?? 12,
    },
  );

  const modes = body.modes ?? ["caption", "recipe"];
  const caption = result.outputs[0] as InstagramOutput | undefined;

  const session = parseSessionCookie(req, process.env);
  if (session && caption) {
    const briefPreview = [
      body.brief?.angle,
      body.brief?.audience,
      body.brief?.notes,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 120);
    await appendRun(
      session,
      {
        runId: result.runId,
        createdAt: new Date().toISOString(),
        briefPreview: briefPreview || "(no brief)",
        captionPreview: caption.caption.slice(0, 160),
        caption,
        recipe: result.recipe,
        model: result.model,
        stub: result.stub,
      },
      process.env,
    );
  }

  res.status(200).json({
    runId: result.runId,
    ...(modes.includes("caption") && caption ? { caption } : {}),
    ...(modes.includes("recipe") && result.recipe
      ? { recipe: result.recipe }
      : {}),
    model: result.model,
    stub: result.stub,
    retrievalIds: result.retrievalIds,
    retrievalSnippets: result.retrievalSnippets ?? [],
  });
}