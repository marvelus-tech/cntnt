import type { VercelRequest, VercelResponse } from "@vercel/node";
import { put } from "@vercel/blob";
import { parseEditRecipe, type PhraseEdl } from "@cntnt/edit-recipe";
import {
  parseHouseVoiceAssemblyReport,
  parseHouseVoiceAudioReports,
} from "@cntnt/render-core";
import type { HousePrepareAsset } from "@cntnt/pipeline/reel/prepare";
import { HouseAnalyzeBlockedError } from "@cntnt/pipeline/reel/analyzeBlocked";
import { prepareHouseReel } from "@cntnt/pipeline/reel/prepare";
import { persistHouseProjectEdits } from "@cntnt/pipeline/reel/patch";
import { MAX_STUDIO_SERVER_INLINE_BASE64_BYTES } from "@cntnt/pipeline/studioLimits";
import { blobAccess } from "../../_lib/blobAccess.js";
import { hasBlobToken } from "../../_lib/mediaJobs.js";
import { ensureVoiceBlobUrlsForStt } from "../../_lib/ensureVoiceSttBlob.js";
import { resolvePrepareAssetsFromBlob } from "../../_lib/studioMediaBlob.js";
import { updateRun } from "../../_lib/runHistory.js";
import { resolvePrincipal } from "../../_lib/resolvePrincipal.js";
import {
  consumeMarginDailyRoute,
  respondMarginDailyLimit,
} from "../../_lib/marginDailyRateLimit.js";
import {
  extractAudioViaModal,
  hasModalAudioExtract,
  hasModalMediaProbe,
  probeMediaViaModal,
} from "../../_lib/modalClient.js";
import type { MediaProbeResult } from "@cntnt/pipeline/reel/mediaIngest";
import { voiceContainerNeedsDecode } from "@cntnt/pipeline/reel/audioExtract";
import { formatHousePrepareError } from "../../_lib/housePrepareErrors.js";

interface PrepareBody {
  assets?: HousePrepareAsset[];
  brand?: { name: string; handle: string; logo?: string };
  vocabularyHint?: string;
  runId?: string;
  recipe?: unknown;
  projectId?: string;
  persistOnly?: boolean;
  phrases?: PhraseEdl[];
  phraseOrder?: string[];
  cutListApproved?: boolean;
  /** Modal stage 2–3 reports and/or assemble `audioReports` (includes stage 6 master). */
  audioReports?: unknown;
  /** Modal `house_voice_assemble_web` report (stages 4–5 master bed). */
  audioAssembly?: unknown;
  whooshEnabled?: boolean;
  endCard?: { start: number; hold: number };
  exportTier?: "master" | "chat" | "small";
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

  if (!body.persistOnly) {
    const daily = await consumeMarginDailyRoute(
      principal.userId,
      "house_prepare",
      process.env,
    );
    if (!daily.allowed) {
      respondMarginDailyLimit(res, daily, "analyze and prepare");
      return;
    }
  }

  if (body.persistOnly) {
    if (!body.runId || !body.recipe) {
      res.status(400).json({ error: "persistOnly requires runId and recipe" });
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
        whooshEnabled: body.whooshEnabled,
        endCard: body.endCard,
        exportTier: body.exportTier,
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
        persisted: true,
      });
    } catch (e) {
      res.status(400).json({
        error: e instanceof Error ? e.message : "Persist failed",
      });
    }
    return;
  }

  if (!body.assets?.length) {
    res.status(400).json({ error: "assets required (name + mime per upload)" });
    return;
  }

  for (const asset of body.assets) {
    if (!asset.base64) continue;
    const bytes = Buffer.byteLength(asset.base64, "base64");
    if (bytes > MAX_STUDIO_SERVER_INLINE_BASE64_BYTES) {
      res.status(400).json({
        error: `Asset ${asset.name} is too large for inline upload. Upload the file in Studio and try again.`,
      });
      return;
    }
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

  const env = process.env;

  try {
    let resolvedAssets = await resolvePrepareAssetsFromBlob(body.assets);
    resolvedAssets = await ensureVoiceBlobUrlsForStt(
      resolvedAssets,
      principal.userId,
      env,
    );
    const prepared = await prepareHouseReel(
      {
        assets: resolvedAssets,
        brand: body.brand,
        vocabularyHint: body.vocabularyHint,
        recipe,
        projectId: body.projectId,
      },
      {
        xaiApiKey: env.XAI_API_KEY,
        uploadExtractedWav: async (takeId, wavBytes) =>
          uploadVoiceWav(principal.userId, takeId, wavBytes, env),
        logModalExtract: (message) => {
          console.warn(`[cntnt] Modal extract ${message}`);
        },
        modalMediaProbe: async ({ inputBytes, inputUrl, filename, logicalPath }) => {
          if (!hasModalMediaProbe(env)) return undefined;
          const out = await probeMediaViaModal(
            inputBytes,
            filename,
            logicalPath,
            env,
            { inputUrl },
          );
          if (!out.ok || !out.probe) return undefined;
          return {
            path: logicalPath,
            ...out.probe,
          } as MediaProbeResult;
        },
        modalAudioExtract: async ({ takeId, inputBytes, inputUrl, filename }) => {
          if (!hasModalAudioExtract(env)) {
            console.warn(
              `[cntnt] Modal extract takeId=${takeId} skipped: not configured (MODAL_EXTRACT_WEB_URL / MODAL_TOKEN_SECRET)`,
            );
            return undefined;
          }
          if (
            inputBytes.length > 0 &&
            !voiceContainerNeedsDecode(inputBytes, undefined, filename)
          ) {
            console.warn(
              `[cntnt] Modal extract takeId=${takeId} skipped: input already WAV`,
            );
            return undefined;
          }
          const out = await extractAudioViaModal(
            inputBytes,
            filename,
            takeId,
            env,
            { inputUrl },
          );
          if (!out.ok) {
            console.warn(
              `[cntnt] Modal extract takeId=${takeId} failed: ${out.error ?? "unknown"}`,
            );
          } else {
            console.info(
              `[cntnt] Modal extract takeId=${takeId} ok wavBytes=${out.wavBytes?.length ?? 0}`,
            );
          }
          if (!out.ok || !out.wavBytes) return undefined;
          return {
            wavBytes: out.wavBytes,
            quietStretches: out.quietStretches,
          };
        },
        env,
        audioReports: parseHouseVoiceAudioReports(body.audioReports),
        audioAssembly: parseHouseVoiceAssemblyReport(body.audioAssembly),
      },
    );

    if (body.runId) {
      await updateRun(
        principal.userId,
        body.runId,
        {
          recipe: prepared.recipe,
          pipelineRunManifest: prepared.recipe.pipelineRunManifest,
        },
        env,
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
      reelTrimmedToTarget: prepared.reelTrimmedToTarget ?? false,
      audioReports: prepared.houseProject.sources.voice
        .filter((v) => v.audioProcess)
        .map((v) => ({ takeId: v.id, ...v.audioProcess })),
      audioAssembly: prepared.houseProject.audioAssembly,
      pipelineRunManifest: prepared.recipe.pipelineRunManifest,
    });
  } catch (e) {
    if (e instanceof HouseAnalyzeBlockedError) {
      res.status(422).json({
        error: e.message,
        analyzeBlocked: true,
        transcribe: e.transcribe,
      });
      return;
    }
    res.status(400).json({
      error: formatHousePrepareError(e),
    });
  }
}

async function uploadVoiceWav(
  userId: string,
  takeId: string,
  wavBytes: Buffer,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  if (!hasBlobToken(env)) return undefined;
  const path = `house-audio/${userId}/${takeId}_${Date.now()}.wav`;
  const blob = await put(path, wavBytes, {
    access: blobAccess(env),
    contentType: "audio/wav",
    allowOverwrite: true,
  });
  return blob.url;
}