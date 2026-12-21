import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { EditRecipe } from "@cntnt/edit-recipe";
import { isApiKeyBearerSecret } from "./apiKeys.js";
import {
  InsufficientCreditsError,
  ensureLedgerMarker,
  ensureWallet,
  fetchLedgerByIdempotencyKey,
  getWalletReelBalance,
  grantCredits,
  isBillingAdmin,
  spendCredits,
} from "./credits.js";
import {
  consumeFreeWatermarkedTrial,
  getFreeWatermarkedTrialState,
  restoreFreeWatermarkedTrial,
} from "./exportTrial.js";
import { hasPostgres } from "./postgres.js";
import {
  creditsForReels,
  freeWatermarkedTrialEligible,
  mediaRenderInputHash,
  mediaRenderInputIdempotencyKey,
  reelsRequiredForRecipe,
} from "./reels.js";
import {
  allowsRepeatInputFreeExport,
  emailAlreadyUsedFreeWatermarked,
  releaseEmailGatedFreeWatermarked,
  reserveEmailGatedFreeWatermarked,
} from "./marginMediaRender.js";
import {
  isApiKeyPrincipal,
  resolvePrincipal,
  type Principal,
} from "./resolvePrincipal.js";

export const MEDIA_RENDER_BILLING_PATH = "/settings/billing";

export type MediaRenderBillingMode =
  | "free_trial_watermarked"
  | "reels"
  | "repeat_input"
  | "admin_skip"
  | "no_postgres";

export interface MediaRenderBillingPlan {
  mode: MediaRenderBillingMode;
  reels: number;
  credits: number;
  watermarked: boolean;
  inputHash: string;
  inputIdempotencyKey: string;
  skipReelSpend: boolean;
  usedFreeTrial: boolean;
}

function isProduction(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production";
}

function mediaRenderBillingScope(renderSections?: string[]): string {
  return renderSections?.length ?
      `partial:${[...renderSections].sort().join(",")}`
    : "full";
}

export function mediaRenderIdempotencyKey(
  jobId: string,
  jobUpdatedAt: string,
  renderSections?: string[],
): string {
  return `spend:media-render:${jobId}:${mediaRenderBillingScope(renderSections)}:${jobUpdatedAt}`;
}

export function mediaRenderRefundIdempotencyKey(
  jobId: string,
  jobUpdatedAt: string,
  renderSections?: string[],
): string {
  return `refund:media-render:${jobId}:${mediaRenderBillingScope(renderSections)}:${jobUpdatedAt}`;
}

export async function resolveMediaRenderPrincipal(
  req: VercelRequest,
  res: VercelResponse,
): Promise<Principal | null> {
  const principal = await resolvePrincipal(req, process.env);
  if (principal) return principal;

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
    return null;
  }

  res.status(401).json({
    error: "Sign in required",
    hint: "Use session cookie or Authorization: Bearer soshl_… (cntnt_… still accepted)",
  });
  return null;
}

export function rejectMediaRenderWithoutPostgres(
  res: VercelResponse,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (isProduction(env) && !hasPostgres(env)) {
    res.status(503).json({
      error: "Billing database required in production",
      hint: "Configure POSTGRES_URL (Neon) before serving media renders",
    });
    return true;
  }
  return false;
}

export function respondInsufficientReels(
  res: VercelResponse,
  balanceReels: number,
  requiredReels: number,
): void {
  res.status(402).json({
    error: "Insufficient reels",
    code: "insufficient_reels",
    balanceReels,
    requiredReels,
    balance: balanceReels,
    required: requiredReels,
    buyUrl: MEDIA_RENDER_BILLING_PATH,
  });
}

export async function planMediaRenderBilling(
  principal: Principal,
  recipe: EditRecipe,
  renderSections: string[] | undefined,
  jobId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MediaRenderBillingPlan> {
  const inputHash = mediaRenderInputHash(recipe, renderSections);
  const inputIdempotencyKey = mediaRenderInputIdempotencyKey(inputHash);
  const reels = reelsRequiredForRecipe(recipe);
  const credits = creditsForReels(reels);

  if (!hasPostgres(env)) {
    return {
      mode: "no_postgres",
      reels,
      credits,
      watermarked: false,
      inputHash,
      inputIdempotencyKey,
      skipReelSpend: true,
      usedFreeTrial: false,
    };
  }

  if (isBillingAdmin(principal.email, env)) {
    return {
      mode: "admin_skip",
      reels,
      credits: 0,
      watermarked: false,
      inputHash,
      inputIdempotencyKey,
      skipReelSpend: true,
      usedFreeTrial: false,
    };
  }

  const priorInputSpend = await fetchLedgerByIdempotencyKey(
    inputIdempotencyKey,
    env,
  );
  if (
    priorInputSpend &&
    (await allowsRepeatInputFreeExport(principal, jobId, recipe, env))
  ) {
    return {
      mode: "repeat_input",
      reels: 0,
      credits: 0,
      watermarked: false,
      inputHash,
      inputIdempotencyKey,
      skipReelSpend: true,
      usedFreeTrial: false,
    };
  }

  const trialState = await getFreeWatermarkedTrialState(principal.userId, env);
  const emailTrialOk = !(await emailAlreadyUsedFreeWatermarked(
    principal.email,
    env,
  ));
  if (
    trialState.available &&
    emailTrialOk &&
    freeWatermarkedTrialEligible(recipe, renderSections)
  ) {
    return {
      mode: "free_trial_watermarked",
      reels: 0,
      credits: 0,
      watermarked: true,
      inputHash,
      inputIdempotencyKey,
      skipReelSpend: true,
      usedFreeTrial: true,
    };
  }

  return {
    mode: "reels",
    reels,
    credits,
    watermarked: false,
    inputHash,
    inputIdempotencyKey,
    skipReelSpend: false,
    usedFreeTrial: false,
  };
}

export async function ensureMediaRenderAffordable(
  principal: Principal,
  plan: MediaRenderBillingPlan,
  res: VercelResponse,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (plan.skipReelSpend) return true;
  if (!hasPostgres(env)) return true;
  if (isBillingAdmin(principal.email, env)) return true;

  await ensureWallet(principal.userId, env);
  const balanceReels = await getWalletReelBalance(principal.userId, env);
  if (balanceReels < plan.reels) {
    respondInsufficientReels(res, balanceReels, plan.reels);
    return false;
  }
  return true;
}

export interface MediaRenderSpendContext {
  jobId: string;
  jobUpdatedAt: string;
  renderSections?: string[];
  plan: MediaRenderBillingPlan;
}

export async function spendMediaRenderBilling(
  principal: Principal,
  res: VercelResponse,
  ctx: MediaRenderSpendContext,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  if (isBillingAdmin(principal.email, env)) return true;

  const { plan } = ctx;

  if (plan.mode === "free_trial_watermarked") {
    const emailReserved = await reserveEmailGatedFreeWatermarked(
      principal,
      ctx.jobId,
      env,
    );
    if (!emailReserved) {
      const balanceReels = await getWalletReelBalance(principal.userId, env);
      respondInsufficientReels(res, balanceReels, plan.reels || 1);
      return false;
    }
    const outcome = await consumeFreeWatermarkedTrial(
      principal.userId,
      ctx.jobId,
      env,
    );
    if (outcome === "already_used") {
      await releaseEmailGatedFreeWatermarked(principal, ctx.jobId, env);
      const balanceReels = await getWalletReelBalance(principal.userId, env);
      respondInsufficientReels(res, balanceReels, plan.reels || 1);
      return false;
    }
    return true;
  }

  if (plan.skipReelSpend) return true;

  const metadata = {
    jobId: ctx.jobId,
    reels: plan.reels,
    credits: plan.credits,
    inputHash: plan.inputHash,
    watermarked: plan.watermarked,
    renderSections: ctx.renderSections ?? null,
    source: isApiKeyPrincipal(principal) ? "api" : "web",
  };

  try {
    await spendCredits(
      {
        userId: principal.userId,
        credits: plan.credits,
        idempotencyKey: mediaRenderIdempotencyKey(
          ctx.jobId,
          ctx.jobUpdatedAt,
          ctx.renderSections,
        ),
        metadata,
      },
      env,
    );
    await ensureLedgerMarker(
      {
        userId: principal.userId,
        idempotencyKey: plan.inputIdempotencyKey,
        metadata: { ...metadata, marker: "render_input_hash" },
      },
      env,
    );

    return true;
  } catch (e) {
    if (e instanceof InsufficientCreditsError) {
      const balanceReels = await getWalletReelBalance(principal.userId, env);
      respondInsufficientReels(res, balanceReels, plan.reels);
      return false;
    }
    throw e;
  }
}

/** Idempotent refund when a billed render never completes (failed trigger or export). */
export async function refundMediaRenderBilling(
  principal: Principal,
  ctx: MediaRenderSpendContext & { reason: string },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  if (isBillingAdmin(principal.email, env)) return;

  const { plan } = ctx;

  if (plan.mode === "free_trial_watermarked" || plan.usedFreeTrial) {
    await restoreFreeWatermarkedTrial(principal.userId, ctx.jobId, env);
    await releaseEmailGatedFreeWatermarked(principal, ctx.jobId, env);
    return;
  }

  if (plan.skipReelSpend || plan.credits <= 0) return;

  await grantCredits(
    {
      userId: principal.userId,
      credits: plan.credits,
      kind: "refund",
      idempotencyKey: mediaRenderRefundIdempotencyKey(
        ctx.jobId,
        ctx.jobUpdatedAt,
        ctx.renderSections,
      ),
      metadata: {
        jobId: ctx.jobId,
        reels: plan.reels,
        credits: plan.credits,
        inputHash: plan.inputHash,
        renderSections: ctx.renderSections ?? null,
        reason: ctx.reason,
        source: isApiKeyPrincipal(principal) ? "api" : "web",
      },
    },
    env,
  );
}

/** @deprecated Use refundMediaRenderBilling */
export async function refundMediaRenderCredits(
  principal: Principal,
  params: {
    jobId: string;
    jobUpdatedAt: string;
    renderSections?: string[];
    reason: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const reels = 1;
  await refundMediaRenderBilling(
    principal,
    {
      ...params,
      plan: {
        mode: "reels",
        reels,
        credits: creditsForReels(reels),
        watermarked: false,
        inputHash: "legacy",
        inputIdempotencyKey: mediaRenderInputIdempotencyKey("legacy"),
        skipReelSpend: false,
        usedFreeTrial: false,
      },
    },
    env,
  );
}