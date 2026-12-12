import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe, type PhraseEdl } from "@cntnt/edit-recipe";
import { persistHouseProjectEdits } from "@cntnt/pipeline";
import { updateRun } from "../../_lib/runHistory.js";
import { resolvePrincipal } from "../../_lib/resolvePrincipal.js";

interface HouseProjectBody {
  runId: string;
  recipe: unknown;
  phrases?: PhraseEdl[];
  phraseOrder?: string[];
  cutListApproved?: boolean;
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

  const body = (req.body ?? {}) as HouseProjectBody;
  if (!body.runId?.trim()) {
    res.status(400).json({ error: "runId required" });
    return;
  }
  if (!body.recipe) {
    res.status(400).json({ error: "recipe required" });
    return;
  }

  let recipe;
  try {
    recipe = parseEditRecipe(body.recipe);
  } catch (e) {
    res.status(400).json({
      error: e instanceof Error ? e.message : "Invalid recipe JSON",
    });
    return;
  }

  try {
    const persisted = persistHouseProjectEdits({
      recipe,
      phrases: body.phrases,
      phraseOrder: body.phraseOrder,
      cutListApproved: body.cutListApproved,
    });

    const updated = await updateRun(
      principal.userId,
      body.runId,
      { recipe: persisted.recipe },
      process.env,
    );
    if (!updated) {
      res.status(404).json({ error: "Run not found" });
      return;
    }

    res.status(200).json({
      houseProject: persisted.houseProject,
      cutList: persisted.cutList,
      recipe: persisted.recipe,
    });
  } catch (e) {
    res.status(400).json({
      error: e instanceof Error ? e.message : "Could not persist house project",
    });
  }
}