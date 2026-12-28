import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import { recipeFromSources } from "@cntnt/pipeline/recipe";
import type {
  EmbeddedChunk,
  GenerationBrief,
  StylePack,
} from "@cntnt/pipeline/types";
import {
  ensureMediaRenderAffordable,
  rejectMediaRenderWithoutPostgres,
  resolveMediaRenderPrincipal,
} from "../_lib/mediaRenderBilling.js";
import { createMediaJob, hasBlobToken } from "../_lib/mediaJobs.js";
import { principalAccountEpoch } from "../_lib/resolvePrincipal.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method === "POST") {
    const principal = await resolveMediaRenderPrincipal(req, res);
    if (!principal) return;
    if (rejectMediaRenderWithoutPostgres(res)) return;
    if (!(await ensureMediaRenderAffordable(principal, res))) return;

    const body = req.body as {
      recipe?: unknown;
      stylePack?: StylePack;
      brief?: GenerationBrief;
      chunks?: EmbeddedChunk[];
    };

    try {
      let recipe;
      if (body.recipe) {
        recipe = parseEditRecipe(body.recipe);
      } else if (body.stylePack && body.chunks) {
        const result = await recipeFromSources(
          body.chunks,
          body.stylePack,
          body.brief ?? {},
          { xaiApiKey: process.env.XAI_API_KEY },
        );
        recipe = result.recipe;
      } else {
        res.status(400).json({
          error: "Provide recipe or stylePack+chunks",
        });
        return;
      }

      const job = await createMediaJob(recipe, process.env, {
        userId: principal.userId,
        accountEpoch: principalAccountEpoch(principal),
      });
      if (!hasBlobToken(process.env)) {
        res.status(201).json({
          job,
          storage: "memory-stub",
          hint: "Set BLOB_READ_WRITE_TOKEN to persist recipe artifacts",
        });
        return;
      }

      res.status(201).json({
        job,
        storage: "blob-ready",
      });
      return;
    } catch (e) {
      res.status(400).json({
        error: e instanceof Error ? e.message : "Invalid recipe",
      });
      return;
    }
  }

  res.setHeader("Allow", "POST");
  res.status(405).json({ error: "Method not allowed" });
}