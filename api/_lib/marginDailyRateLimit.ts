import {
  marginPrepareDailyLimit,
  marginPreviewProxyDailyLimit,
  utcDayString,
} from "./marginGuardrails.js";
import { hasPostgres, sql } from "./postgres.js";

export type MarginDailyRouteKey = "house_prepare" | "preview_proxy";

function limitForRoute(routeKey: MarginDailyRouteKey, env: NodeJS.ProcessEnv): number {
  if (routeKey === "house_prepare") return marginPrepareDailyLimit(env);
  return marginPreviewProxyDailyLimit(env);
}

export interface MarginDailyRateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  dayUtc: string;
}

/** Increment and enforce per-account daily caps (UTC day). */
export async function consumeMarginDailyRoute(
  userId: string,
  routeKey: MarginDailyRouteKey,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MarginDailyRateLimitResult> {
  const limit = limitForRoute(routeKey, env);
  const dayUtc = utcDayString();
  if (!hasPostgres(env)) {
    return { allowed: true, count: 1, limit, dayUtc };
  }

  const { rows } = await sql<{ count: number }>`
    INSERT INTO margin_daily_counters (user_id, route_key, day_utc, count)
    VALUES (${userId}, ${routeKey}, ${dayUtc}::date, 1)
    ON CONFLICT (user_id, route_key, day_utc)
    DO UPDATE SET count = margin_daily_counters.count + 1
  WHERE margin_daily_counters.count < ${limit}
    RETURNING count
  `;

  if (rows[0]) {
    return {
      allowed: true,
      count: Number(rows[0].count),
      limit,
      dayUtc,
    };
  }

  const { rows: current } = await sql<{ count: number }>`
    SELECT count FROM margin_daily_counters
    WHERE user_id = ${userId}
      AND route_key = ${routeKey}
      AND day_utc = ${dayUtc}::date
    LIMIT 1
  `;
  const count = Number(current[0]?.count ?? limit);
  return { allowed: false, count, limit, dayUtc };
}

export function respondMarginDailyLimit(
  res: import("@vercel/node").VercelResponse,
  result: MarginDailyRateLimitResult,
  routeLabel: string,
): void {
  res.status(429).json({
    error: `Daily limit reached for ${routeLabel}. Try again tomorrow (UTC).`,
    code: "daily_limit",
    limit: result.limit,
    count: result.count,
    dayUtc: result.dayUtc,
  });
}