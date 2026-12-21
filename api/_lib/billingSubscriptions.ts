import { hasPostgres, sql } from "./postgres.js";

export type CreatorSubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export interface CreatorSubscriptionRow {
  userId: string;
  stripeSubscriptionId: string;
  stripeCustomerId: string | null;
  status: CreatorSubscriptionStatus;
  currentPeriodEnd: string | null;
}

const ACTIVE_STATUSES: CreatorSubscriptionStatus[] = ["active", "trialing"];

export function isCreatorSubscriptionActive(
  status: string,
  currentPeriodEnd: Date | null,
): boolean {
  if (!ACTIVE_STATUSES.includes(status as CreatorSubscriptionStatus)) {
    return false;
  }
  if (!currentPeriodEnd) return true;
  return currentPeriodEnd.getTime() > Date.now();
}

export async function upsertCreatorSubscription(
  row: {
    userId: string;
    stripeSubscriptionId: string;
    stripeCustomerId?: string | null;
    status: string;
    currentPeriodEnd?: Date | null;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!hasPostgres(env)) return;
  await sql`
    INSERT INTO stripe_subscriptions (
      user_id,
      stripe_subscription_id,
      stripe_customer_id,
      status,
      current_period_end,
      updated_at
    ) VALUES (
      ${row.userId},
      ${row.stripeSubscriptionId},
      ${row.stripeCustomerId ?? null},
      ${row.status},
      ${row.currentPeriodEnd ?? null},
      NOW()
    )
  ON CONFLICT (user_id) DO UPDATE SET
      stripe_subscription_id = EXCLUDED.stripe_subscription_id,
      stripe_customer_id = EXCLUDED.stripe_customer_id,
      status = EXCLUDED.status,
      current_period_end = EXCLUDED.current_period_end,
      updated_at = NOW()
  `;
}

export async function getCreatorSubscription(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CreatorSubscriptionRow | null> {
  if (!hasPostgres(env)) return null;
  const { rows } = await sql<{
    user_id: string;
    stripe_subscription_id: string;
    stripe_customer_id: string | null;
    status: string;
    current_period_end: Date | null;
  }>`
    SELECT user_id, stripe_subscription_id, stripe_customer_id, status, current_period_end
    FROM stripe_subscriptions
    WHERE user_id = ${userId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  const end = row.current_period_end;
  return {
    userId: row.user_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    stripeCustomerId: row.stripe_customer_id,
    status: row.status as CreatorSubscriptionStatus,
    currentPeriodEnd:
      end instanceof Date ? end.toISOString() : end ? String(end) : null,
  };
}

export async function hasActiveCreatorMonthly(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  const sub = await getCreatorSubscription(userId, env);
  if (!sub) return false;
  const end =
    sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
  return isCreatorSubscriptionActive(sub.status, end);
}