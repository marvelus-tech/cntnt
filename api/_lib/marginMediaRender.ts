import { createHash, randomBytes } from "node:crypto";
import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  MARGIN_JOB_FREE_REEXPORTS_PER_24H,
  MARGIN_JOB_REEXPORT_WINDOW_MS,
  marginFreeWatermarkedDailyGlobalCap,
  utcDayString,
} from "./marginGuardrails.js";
import { hasPostgres, sql } from "./postgres.js";
import type { Principal } from "./resolvePrincipal.js";

const FREE_WATERMARK_GLOBAL_KEY = "free_watermarked_render";

export function sourceClipFingerprint(recipe: EditRecipe): string {
  const urls = recipe.houseSourceUrls ?? {};
  const keys = Object.keys(urls).sort();
  const payload = keys.map((k) => `${k}:${urls[k]}`).join("|");
  if (!payload) return "no_sources";
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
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

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: string }).code === "23505"
  );
}

/** PR3 cap: same job + same sources, max 3 free re-exports per 24h. */
export async function allowsRepeatInputFreeExport(
  principal: Principal,
  jobId: string,
  recipe: EditRecipe,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  const sourceFingerprint = sourceClipFingerprint(recipe);
  const priorFingerprint = await latestJobSourceFingerprint(
    principal.userId,
    jobId,
    env,
  );
  if (priorFingerprint !== null && priorFingerprint !== sourceFingerprint) {
    return false;
  }
  const recent = await countJobReexportsLast24h(
    principal.userId,
    jobId,
    sourceFingerprint,
    env,
  );
  return recent < MARGIN_JOB_FREE_REEXPORTS_PER_24H;
}

export async function emailAlreadyUsedFreeWatermarked(
  email: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return false;
  const normalized = email.trim().toLowerCase();
  const { rows } = await sql<{ email_normalized: string }>`
    SELECT email_normalized FROM margin_free_watermarked_emails
    WHERE email_normalized = ${normalized}
    LIMIT 1
  `;
  return Boolean(rows[0]);
}

/** Reserve email slot + global daily cap when starting a free watermarked render. */
export async function reserveEmailGatedFreeWatermarked(
  principal: Principal,
  jobId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  if (!hasPostgres(env)) return true;
  const email = principal.email.trim().toLowerCase();
  if (!email) return false;
  if (await emailAlreadyUsedFreeWatermarked(email, env)) return false;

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

export async function releaseEmailGatedFreeWatermarked(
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

export async function recordMarginJobReexport(
  principal: Principal,
  jobId: string,
  recipe: EditRecipe,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  const id = `mre_${randomBytes(8).toString("hex")}`;
  const sourceFingerprint = sourceClipFingerprint(recipe);
  await sql`
    INSERT INTO margin_job_reexports (
      id, user_id, job_id, source_fingerprint, created_at
    ) VALUES (
      ${id}, ${principal.userId}, ${jobId}, ${sourceFingerprint}, NOW()
    )
  `;
}