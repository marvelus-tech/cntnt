import type Stripe from "stripe";
import { del } from "@vercel/blob";
import { dropboxUserKey, getDropboxToken } from "./dropboxOAuth.js";
import { hasPostgres, sql } from "./postgres.js";
import { parseSessionCookie, type SessionPayload } from "./authSession.js";
import {
  getMediaJob,
  hasBlobToken,
  updateMediaJob,
  type MediaJob,
} from "./mediaJobs.js";
import { listStudioExports } from "./mediaJobHistory.js";
import { listRuns, deleteRun } from "./runHistory.js";
import { getCreatorSubscription } from "./billingSubscriptions.js";
import { deleteBlobPrefix, deleteBlobRef, type BlobPurgeStats } from "./userBlobPurge.js";
import type { VercelRequest } from "@vercel/node";

export const ACCOUNT_DELETE_CONFIRMATION = "DELETE MY ACCOUNT";

export interface AccountDeletionBody {
  confirmPhrase?: string;
  confirmEmail?: string;
}

export function parseAccountDeletionBody(body: unknown): AccountDeletionBody | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  return {
    confirmPhrase:
      typeof raw.confirmPhrase === "string" ? raw.confirmPhrase.trim() : undefined,
    confirmEmail:
      typeof raw.confirmEmail === "string" ? raw.confirmEmail.trim() : undefined,
  };
}

/** Both phrase and email must match the signed-in account (Apple-style confirmation). */
export function accountDeletionConfirmed(
  session: SessionPayload,
  body: AccountDeletionBody,
): boolean {
  const emailOk =
    body.confirmEmail?.trim().toLowerCase() ===
    session.email.trim().toLowerCase();
  const phraseOk =
    body.confirmPhrase === ACCOUNT_DELETE_CONFIRMATION;
  return emailOk && phraseOk;
}

export interface StripeSubscriptionCanceler {
  cancelSubscription(subscriptionId: string): Promise<void>;
}

export function stripeSubscriptionCanceler(
  stripe: Stripe,
): StripeSubscriptionCanceler {
  return {
    async cancelSubscription(subscriptionId: string) {
      await stripe.subscriptions.cancel(subscriptionId);
    },
  };
}

async function collectJobIdsForUser(
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  const ids = new Set<string>();
  for (const row of await listStudioExports(userId, env)) {
    ids.add(row.jobId);
  }
  if (hasPostgres(env)) {
    const { rows } = await sql<{ job_id: string }>`
      SELECT DISTINCT job_id FROM margin_job_reexports WHERE user_id = ${userId}
    `;
    for (const row of rows) ids.add(row.job_id);
  }
  return [...ids];
}

async function finalizeInFlightJobs(
  jobIds: string[],
  env: NodeJS.ProcessEnv,
): Promise<void> {
  for (const id of jobIds) {
    const job = await getMediaJob(id, env);
    if (!job) continue;
    if (job.status === "queued" || job.status === "rendering") {
      const cancelled: MediaJob = {
        ...job,
        status: "failed",
        error: "Cancelled because the account was deleted.",
        updatedAt: new Date().toISOString(),
      };
      await updateMediaJob(cancelled, env);
    }
    if (job.outputMp4Url) {
      await deleteBlobRef(job.outputMp4Url, env);
    }
    await deleteBlobRef(`media-outputs/${id}.mp4`, env);
    if (hasBlobToken(env)) {
      const token = env.BLOB_READ_WRITE_TOKEN!.trim();
      try {
        await del(`media-jobs/${id}.json`, { token });
      } catch {
        /* stub */
      }
    }
  }
}

async function purgeUserBlobPrefixes(
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<BlobPurgeStats> {
  const stats: BlobPurgeStats = { scanned: 0, deleted: 0, errors: 0 };
  const prefixes = [
    `studio-uploads/${userId}/`,
    `house-stt/${userId}/`,
    `house-audio/${userId}/`,
    `runs/${userId}/`,
    `media-jobs/${userId}/`,
  ];
  for (const prefix of prefixes) {
    await deleteBlobPrefix(prefix, env, stats);
  }
  return stats;
}

async function deleteDropboxIntegration(
  email: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const key = dropboxUserKey(email);
  const had = await getDropboxToken(key, env);
  if (!had) return;
  await deleteBlobRef(`dropbox-tokens/${key}.json`, env);
}

async function deleteRunsForUser(
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const runs = await listRuns(userId, env);
  for (const row of runs) {
    await deleteRun(userId, row.runId, env);
  }
}

async function scrubFeedbackRows(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  if (!hasPostgres(env)) return;
  const normalized = email.trim().toLowerCase();
  await sql`
    DELETE FROM user_feedback
    WHERE user_id = ${userId} OR lower(email) = ${normalized}
  `;
}

export interface AccountDeletionResult {
  userId: string;
  blob: BlobPurgeStats;
  subscriptionCancelled: boolean;
}

export interface AccountDeletionOptions {
  stripe?: StripeSubscriptionCanceler | null;
}

/**
 * Permanently deletes the signed-in user's account and personal data.
 * Requires Postgres. Stripe canceler is optional (skipped when null).
 */
export async function deleteAccountForUser(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
  options: AccountDeletionOptions = {},
): Promise<AccountDeletionResult> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
  }

  let subscriptionCancelled = false;
  const sub = await getCreatorSubscription(userId, env);
  const subActive =
    sub &&
    (sub.status === "active" ||
      sub.status === "trialing" ||
      sub.status === "past_due");
  if (subActive && !options.stripe) {
    throw new Error("STRIPE_SECRET_KEY required to cancel active subscriptions");
  }
  if (subActive && options.stripe) {
    await options.stripe.cancelSubscription(sub!.stripeSubscriptionId);
    subscriptionCancelled = true;
  }

  const jobIds = await collectJobIdsForUser(userId, env);
  await finalizeInFlightJobs(jobIds, env);
  const blob = await purgeUserBlobPrefixes(userId, env);
  await deleteRunsForUser(userId, env);
  await deleteDropboxIntegration(email, env);
  await scrubFeedbackRows(userId, email, env);

  await sql`DELETE FROM users WHERE id = ${userId}`;

  return { userId, blob, subscriptionCancelled };
}

export async function resolveSessionForDeletion(
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SessionPayload | null> {
  return parseSessionCookie(req, env);
}