import type { VercelRequest, VercelResponse } from "@vercel/node";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import { chunkDocument } from "@cntnt/pipeline/chunk";
import { embedChunks } from "@cntnt/pipeline/embed";
import { generateInstagramCaption } from "@cntnt/pipeline/generate";
import { ingest } from "@cntnt/pipeline/ingest";
import type {
  GenerationBrief,
  InstagramOutput,
  StylePack,
} from "@cntnt/pipeline/types";
import { appendRun } from "./_lib/runHistory.js";
import { isApiKeyBearerSecret } from "./_lib/apiKeys.js";
import {
  CREDIT_MENU,
  MIN_CREDITS_PER_GENERATE,
  InsufficientCreditsError,
  creditsForGenerateSuccess,
  ensureWallet,
  getWalletBalance,
  isBillingAdmin,
  spendCredits,
} from "./_lib/credits.js";
import { hasPostgres } from "./_lib/postgres.js";
import { isApiKeyPrincipal, resolvePrincipal } from "./_lib/resolvePrincipal.js";
import { logUsageEvent } from "./_lib/usage.js";

const BILLING_PATH = "/settings/billing";

function isProduction(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production";
}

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

  const principal = await resolvePrincipal(req, process.env);
  if (!principal) {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader?.startsWith("Bearer ") ?
        authHeader.slice("Bearer ".length).trim()
      : "";
    const bearer = bearerToken && isApiKeyBearerSecret(bearerToken);
    if (bearer && !process.env.POSTGRES_URL?.trim()) {
      res.status(503).json({
        error: "API key auth requires POSTGRES_URL",
        hint: "Configure Vercel Postgres or sign in with the web app",
      });
      return;
    }
    res.status(401).json({
      error: "Sign in required",
      hint: "Sign in from the web app or use an API key from Your work.",
    });
    return;
  }

  const env = process.env;
  if (isProduction(env) && !hasPostgres(env)) {
    res.status(503).json({
      error: "Billing is temporarily unavailable. Try again later.",
    });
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

  const billingAdmin = isBillingAdmin(principal.email, env);
  if (hasPostgres(env)) {
    await ensureWallet(principal.userId, env);
    if (!billingAdmin) {
      const balance = await getWalletBalance(principal.userId, env);
      if (balance < MIN_CREDITS_PER_GENERATE) {
        res.status(402).json({
          error: "Insufficient credits",
          code: "insufficient_credits",
          balance,
          required: MIN_CREDITS_PER_GENERATE,
          buyUrl: BILLING_PATH,
        });
        return;
      }
    }
  }

  let result;
  try {
    result = await generateInstagramCaption(
      {
        projectId: `api_${Date.now()}`,
        stylePack: body.stylePack,
        brief: body.brief ?? {},
        chunks: embedded,
        documentNames,
      },
      {
        xaiApiKey: process.env.XAI_API_KEY,
        durationSec: body.stylePack.video?.maxDurationSec ?? 60,
      },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Generation failed";
    res.status(502).json({
      error:
        msg.includes("xAI") || msg.includes("xai")
          ? "Caption generation is temporarily unavailable. Try again in a moment."
          : msg,
    });
    return;
  }

  const modes = body.modes ?? ["caption", "recipe"];
  const caption = result.outputs[0] as InstagramOutput | undefined;
  const source = isApiKeyPrincipal(principal) ? "api" : "web";

  if (caption) {
    const briefPreview = [
      body.brief?.angle,
      body.brief?.audience,
      body.brief?.notes,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 120);
    await appendRun(
      { userId: principal.userId, email: principal.email },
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

    const creditsCharged = creditsForGenerateSuccess({
      stub: result.stub,
      usage: result.usage,
    });

    if (hasPostgres(env) && !billingAdmin && creditsCharged > 0) {
      try {
        await spendCredits(
          {
            userId: principal.userId,
            credits: creditsCharged,
            idempotencyKey: `spend:${result.runId}`,
            metadata: {
              runId: result.runId,
              menu: CREDIT_MENU.studio_generate,
            },
          },
          env,
        );
      } catch (e) {
        if (e instanceof InsufficientCreditsError) {
          res.status(402).json({
            error: "Insufficient credits",
            code: "insufficient_credits",
            balance: e.balance,
            required: e.required,
            buyUrl: BILLING_PATH,
          });
          return;
        }
        throw e;
      }
    }

    await logUsageEvent(
      {
        userId: principal.userId,
        runId: result.runId,
        model: result.model,
        inputTokens: result.usage?.inputTokens ?? 0,
        outputTokens: result.usage?.outputTokens ?? 0,
        latencyMs: result.usage?.latencyMs,
        stub: result.stub,
        source,
        creditsCharged,
      },
      env,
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
    usage: result.usage ?? { inputTokens: 0, outputTokens: 0 },
  });
}