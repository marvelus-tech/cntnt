import { createHash, randomBytes } from "node:crypto";
import type { EditRecipe } from "@cntnt/edit-recipe";
import type { VercelResponse } from "@vercel/node";
import {
  ensureLedgerMarker,
  getLedgerByIdempotencyKey,
  isBillingAdmin,
  MEDIA_RENDER_CREDITS,
} from "./credits.js";
import {
  MARGIN_FREE_WATERMARK_MAX_SECONDS,
  MARGIN_JOB_FREE_REEXPORTS_PER_24H,
  MARGIN_JOB_REEXPORT_WINDOW_MS,
  marginFreeWatermarkedDailyGlobalCap,
  utcDayString,
} from "./marginGuardrails.js";
import { hasPostgres, sql } from "./postgres.js";
import type { Principal } from "./resolvePrincipal.js";

export type MarginRenderSpendMode =
  | "admin_skip"
  | "no_postgres"
  | "job_reexport_free"
  | "free_watermarked"
  | "paid";

export interface MarginRenderSpendPlan {
  mode: MarginRenderSpendMode;
  skipCreditSpend: boolean;
  exportWatermarked: boolean;
  sourceFingerprint: string;
  inputHash: string;
  inputIdempotencyKey: string;
  recordReexportOnSuccess: boolean;
  reservedFreeWatermarked: boolean;
  freeWatermarkedEmail: string | null;
}

const FREE_WATERMARK_GLOBAL_KEY = "free_watermarked_render";

export function exportDurationSeconds(recipe: EditRecipe): number {
  if (typeof recipe.durationSec === "number" && recipe.durationSec > 0) {
    return recipe.durationSec;
  }
  const preview = recipe.houseProject?.draftPreview?.durationSec;
  if (typeof preview === "number" && preview > 0) return preview;
  return 60;
}

export function sourceClipFingerprint(recipe: EditRecipe): string {
  const urls = recipe.houseSourceUrls ?? {};
  const keys = Object.keys(urls).sort();
  const payload = keys.map((k) => `${k}:${urls[k]}`).join("|");
  if (!payload) return "no_sources";
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

export function mediaRenderInputHash(
  recipe: EditRecipe,
  renderSections?: string[],
): string {
  const payload = {
    durationSec: exportDurationSeconds(recipe),
    houseExportTier:
      recipe.houseExportTier ??
      recipe.houseProject?.exportProfile?.tier ??
      "master",
    houseProject: recipe.houseProject,
    houseSourceUrls: recipe.houseSourceUrls ?? null,
    renderSections:
      renderSections?.length ? [...renderSections].sort() : null,
    visual: recipe.visual ?? null,
    videoSource: recipe.videoSource ?? null,
  };
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 40);
}

export function mediaRenderInputIdempotencyKey(inputHash: string): string {
  return `spend:media-render:input:${inputHash}`;
}

function freeWatermarkedEligible(
  recipe: EditRecipe,
  renderSections?: string[],
): boolean {
  if (renderSections?.length) return false;
  return exportDurationSeconds(recipe) <= MARGIN_FREE_WATERMARK_MAX_SECONDS;
}

async function countJobReexportsLast24h(
  userId: string,
  jobId: string,
  sourceFingerprint: string,
  env: NodeJS.ProcessEnv,
): Promise<number> {
  const since = new Date(Date.now() - MARGIN_JOB_REEXPORT_WINDOW_MS).toISOString();
  const { rows } = await sql<{ c: number }>`
    SELECT COUNT(*)::int AS c
    FROM margin_job_reexports
    WHERE user_id = ${userId}
      AND job_id = ${jobId}
      AND source_fingerprint = ${sourceFingerprint}
      AND created_at >= ${since}::timestamptz
  `;
  return Number(rows[0]?.c ?? 0);
}

async function latestJobSourceFingerprint(
  userId: string,
  jobId: string,
  env: NodeJS.ProcessEnv,
): Promise<string | null> {
  const { rows } = await sql<{ source_fingerprint: string }>`
    SELECT source_fingerprint
    FROM margin_job_reexports
    WHERE user_id = ${userId} AND job_id = ${jobId}
    ORDER BY created_at DESC
    LIMIT 1
  `;
  return rows[0]?.source_fingerprint ?? null;
}

async function tryReserveFreeWatermarked(
  principal: Principal,
  jobId: string,
  env: NodeJS.ProcessEnv,
): Promise<boolean> {
  const email = principal.email.trim().toLowerCase();
  if (!email) return false;
  const dayUtc = utcDayString();
  const cap = marginFreeWatermarkedDailyGlobalCap(env);

  const global = await sql<{ count: number }>`
    INSERT INTO margin_global_daily_counters (counter_key, day_utc, count)
    VALUES (${FREE_WATERMARK_GLOBAL_KEY}, ${dayUtc}::date, 1)
    ON CONFLICT (counter_key, day_utc)
    DO UPDATE SET count = margin_global_daily_counters.count + 1
  WHERE margin_global_daily_counters.count < ${cap}
    RETURNING count
  `;
  if (!global.rows[0]) return false;

  try {
    await sql`
      INSERT INTO margin_free_watermarked_emails (
        email_normalized, user_id, job_id, used_at
      ) VALUES (
        ${email}, ${principal.userId}, ${jobId}, NOW()
      )
    `;
    return true;
  } catch (e) {
    if (isUniqueViolation(e)) {
      await sql`
        UPDATE margin_global_daily_counters
        SET count = GREATEST(count - 1, 0)
        WHERE counter_key = ${FREE_WATERMARK_GLOBAL_KEY}
          AND day_utc = ${dayUtc}::date
      `;
      return false;
    }
    throw e;
  }
}

export async function releaseFreeWatermarkedReservation(
  principal: Principal,
  jobId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  const email = principal.email.trim().toLowerCase();
  const dayUtc = utcDayString();
  const { rows } = await sql<{ email_normalized: string }>`
    DELETE FROM margin_free_watermarked_emails
    WHERE email_normalized = ${email}
      AND user_id = ${principal.userId}
      AND job_id = ${jobId}
    RETURNING email_normalized
  `;
  if (rows[0]) {
    await sql`
      UPDATE margin_global_daily_counters
      SET count = GREATEST(count - 1, 0)
      WHERE counter_key = ${FREE_WATERMARK_GLOBAL_KEY}
        AND day_utc = ${dayUtc}::date
    `;
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "23505"
  );
}

export async function planMarginRenderSpend(
  principal: Principal,
  params: {
    jobId: string;
    recipe: EditRecipe;
    renderSections?: string[];
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<MarginRenderSpendPlan> {
  const sourceFingerprint = sourceClipFingerprint(params.recipe);
  const inputHash = mediaRenderInputHash(params.recipe, params.renderSections);
  const inputIdempotencyKey = mediaRenderInputIdempotencyKey(inputHash);

  const base: MarginRenderSpendPlan = {
    mode: "paid",
    skipCreditSpend: false,
    exportWatermarked: false,
    sourceFingerprint,
    inputHash,
    inputIdempotencyKey,
    recordReexportOnSuccess: false,
    reservedFreeWatermarked: false,
    freeWatermarkedEmail: null,
  };

  if (!hasPostgres(env)) {
    return { ...base, mode: "no_postgres", skipCreditSpend: true };
  }
  if (isBillingAdmin(principal.email, env)) {
    return { ...base, mode: "admin_skip", skipCreditSpend: true };
  }

  const priorInput = await getLedgerByIdempotencyKey(inputIdempotencyKey, env);
  const priorFingerprint = await latestJobSourceFingerprint(
    principal.userId,
    params.jobId,
    env,
  );
  const sourceChanged =
    priorFingerprint !== null && priorFingerprint !== sourceFingerprint;

  if (priorInput && !sourceChanged) {
    const recent = await countJobReexportsLast24h(
      principal.userId,
      params.jobId,
      sourceFingerprint,
      env,
    );
    if (recent < MARGIN_JOB_FREE_REEXPORTS_PER_24H) {
      return {
        ...base,
        mode: "job_reexport_free",
        skipCreditSpend: true,
        recordReexportOnSuccess: true,
      };
    }
  }

  if (
    freeWatermarkedEligible(params.recipe, params.renderSections) &&
    !priorInput
  ) {
    const reserved = await tryReserveFreeWatermarked(
      principal,
      params.jobId,
      env,
    );
    if (reserved) {
      return {
        ...base,
        mode: "free_watermarked",
        skipCreditSpend: true,
        exportWatermarked: true,
        reservedFreeWatermarked: true,
        freeWatermarkedEmail: principal.email.trim().toLowerCase(),
      };
    }
  }

  return base;
}

export async function finalizeMarginRenderSpend(
  principal: Principal,
  plan: MarginRenderSpendPlan,
  params: { jobId: string },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env) || plan.mode === "admin_skip" || plan.mode === "no_postgres") {
    return;
  }

  const id = `mre_${randomBytes(8).toString("hex")}`;
  await sql`
    INSERT INTO margin_job_reexports (
      id, user_id, job_id, source_fingerprint, created_at
    ) VALUES (
      ${id}, ${principal.userId}, ${params.jobId}, ${plan.sourceFingerprint}, NOW()
    )
  `;

  await ensureLedgerMarker(
    {
      userId: principal.userId,
      idempotencyKey: plan.inputIdempotencyKey,
      metadata: {
        jobId: params.jobId,
        mode: plan.mode,
        sourceFingerprint: plan.sourceFingerprint,
      },
    },
    env,
  );
}

export function respondMarginRenderBlocked(
  res: VercelResponse,
  message: string,
  code: string,
): void {
  res.status(402).json({
    error: message,
    code,
    required: MEDIA_RENDER_CREDITS,
    buyUrl: "/settings/billing",
  });
}