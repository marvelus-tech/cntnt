import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import { prepareHouseReel, type HousePrepareAsset } from "@cntnt/pipeline";
import { updateRun } from "../../_lib/runHistory.js";
import { resolvePrincipal } from "../../_lib/resolvePrincipal.js";

interface PrepareBody {
  assets?: HousePrepareAsset[];
  brand?: { name: string; handle: string; logo?: string };
  vocabularyHint?: string;
  runId?: string;
  recipe?: unknown;
  projectId?: string;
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

  const principal = await resolvePrincipal(req, process.env);
  if (!principal) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  const body = (req.body ?? {}) as PrepareBody;
  if (!body.assets?.length) {
    res.status(400).json({ error: "assets required (name + mime per upload)" });
    return;
  }

  let recipe;
  if (body.recipe) {
    try {
      recipe = parseEditRecipe(body.recipe);
    } catch (e) {
      res.status(400).json({
        error: e instanceof Error ? e.message : "Invalid recipe JSON",
      });
      return;
    }
  }

  try {
    const prepared = await prepareHouseReel(
      {
        assets: body.assets,
        brand: body.brand,
        vocabularyHint: body.vocabularyHint,
        recipe,
        projectId: body.projectId,
      },
      { xaiApiKey: process.env.XAI_API_KEY },
    );

    if (body.runId) {
      await updateRun(
        principal.userId,
        body.runId,
        { recipe: prepared.recipe },
        process.env,
      );
    }

    res.status(200).json({
      houseProject: prepared.houseProject,
      cutList: prepared.cutList,
      recipe: prepared.recipe,
      ingest: prepared.ingest,
      transcribe: prepared.transcribe.map((t) => ({
        takeId: t.takeId,
        model: t.model,
        stub: t.stub,
        wordCount: t.words.length,
      })),
      stubPipeline: prepared.stubPipeline,
    });
  } catch (e) {
    res.status(400).json({
      error: e instanceof Error ? e.message : "House prepare failed",
    });
  }
}