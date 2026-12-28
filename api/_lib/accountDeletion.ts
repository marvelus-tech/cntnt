import type Stripe from "stripe";
import {
  beginAccountDeletion,
  finalizeDeletedAccount,
} from "./accountRegistry.js";
import { dropboxUserKey, getDropboxToken } from "./dropboxOAuth.js";
import { hasPostgres, sql } from "./postgres.js";
import { parseSessionCookie, type SessionPayload } from "./authSession.js";
import {
  getMediaJob,
  hasBlobToken,
  updateMediaJob,
} from "./mediaJobs.js";
import { getCreatorSubscription } from "./billingSubscriptions.js";
import {
  collectAllOwnedJobIds,
  mediaJobJsonPath,
  mediaOutputPath,
} from "./userMediaInventory.js";
import {
  deleteBlobPrefixStrict,
  deleteBlobRefStrict,
  type BlobPurgeStats,
  BlobPurgeFailedError,
} from "./userBlobPurge.js";
import type { VercelRequest } from "@vercel/node";

export const ACCOUNT_DELETE_CONFIRMATION = "DELETE MY ACCOUNT";

export interface AccountDeletionBody {
  confirmPhrase?: string;
  confirmEmail?: string;
}

export class AccountDeletionFailedError extends Error {
  constructor(
    message: string,
    readonly phase: string,
    readonly retryable: boolean,
    readonly details?: string[],
  ) {
    super(message);
    this.name = "AccountDeletionFailedError";
  }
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

export function accountDeletionConfirmed(
  session: SessionPayload,
  body: AccountDeletionBody,
): boolean {
  const emailOk =
    body.confirmEmail?.trim().toLowerCase() ===
    session.email.trim().toLowerCase();
  const phraseOk = body.confirmPhrase === ACCOUNT_DELETE_CONFIRMATION;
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

function mergeStats(a: BlobPurgeStats, b: BlobPurgeStats): BlobPurgeStats {
  return {
    scanned: a.scanned + b.scanned,
    deleted: a.deleted + b.deleted,
    notFound: a.notFound + b.notFound,
  };
}

async function markJobsCancelledForDeletion(
  jobIds: Iterable<string>,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  for (const id of jobIds) {
    const job = await getMediaJob(id, env);
    if (!job) continue;
    await updateMediaJob(
      id,
      {
        status: "failed",
        error: "Cancelled because the account was deleted.",
      },
      env,
    );
  }
}

async function deleteOwnedJobArtifacts(
  jobIds: ReadonlySet<string>,
  env: NodeJS.ProcessEnv,
  stats: BlobPurgeStats,
): Promise<BlobPurgeStats> {
  let total = stats;
  for (const id of jobIds) {
    const job = await getMediaJob(id, env);
    if (job?.outputMp4Url) {
      const outcome = await deleteBlobRefStrict(job.outputMp4Url, env);
      if (outcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
      if (outcome === "not_found") total = { ...total, notFound: total.notFound + 1 };
    }
    const outputPath = mediaOutputPath(id);
    const outputOutcome = await deleteBlobRefStrict(outputPath, env);
    if (outputOutcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
    if (outputOutcome === "not_found") total = { ...total, notFound: total.notFound + 1 };

    const jsonPath = mediaJobJsonPath(id);
    const jsonOutcome = await deleteBlobRefStrict(jsonPath, env);
    if (jsonOutcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
    if (jsonOutcome === "not_found") total = { ...total, notFound: total.notFound + 1 };
  }
  return total;
}

async function purgeUserBlobPrefixes(
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<BlobPurgeStats> {
  const prefixes = [
    `studio-uploads/${userId}/`,
    `house-stt/${userId}/`,
    `house-audio/${userId}/`,
    `runs/${userId}/`,
    `media-jobs/${userId}/`,
  ];
  let total: BlobPurgeStats = { scanned: 0, deleted: 0, notFound: 0 };
  for (const prefix of prefixes) {
    total = mergeStats(total, await deleteBlobPrefixStrict(prefix, env));
  }
  return total;
}

async function deleteDropboxIntegration(
  email: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const key = dropboxUserKey(email);
  const had = await getDropboxToken(key, env);
  if (!had) return;
  await deleteBlobRefStrict(`dropbox-tokens/${key}.json`, env);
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
  jobsRemoved: number;
}

export interface AccountDeletionOptions {
  stripe?: StripeSubscriptionCanceler | null;
}

/**
 * Permanently deletes the signed-in user's account and personal data.
 * Leaves the user row in place (deletion_in_progress) until storage cleanup succeeds.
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

  await beginAccountDeletion(userId, env);

  let subscriptionCancelled = false;
  try {
    const sub = await getCreatorSubscription(userId, env);
    const subActive =
      sub &&
      (sub.status === "active" ||
        sub.status === "trialing" ||
        sub.status === "past_due");
    if (subActive && !options.stripe) {
      throw new AccountDeletionFailedError(
        "Active subscription requires Stripe to cancel billing first",
        "stripe",
        true,
      );
    }
    if (subActive && options.stripe) {
      await options.stripe.cancelSubscription(sub.stripeSubscriptionId);
      subscriptionCancelled = true;
    }

    const jobIds = await collectAllOwnedJobIds(userId, env);
    await markJobsCancelledForDeletion(jobIds, env);

    let blob: BlobPurgeStats = { scanned: 0, deleted: 0, notFound: 0 };
    try {
      blob = await purgeUserBlobPrefixes(userId, env);
      blob = await deleteOwnedJobArtifacts(jobIds, env, blob);
    } catch (error) {
      if (error instanceof BlobPurgeFailedError) {
        throw new AccountDeletionFailedError(
          error.message,
          "blob",
          true,
          error.failures.map((f) => f.ref),
        );
      }
      throw error;
    }

    await deleteDropboxIntegration(email, env);
    await scrubFeedbackRows(userId, email, env);

    await finalizeDeletedAccount(userId, email, env);

    return {
      userId,
      blob,
      subscriptionCancelled,
      jobsRemoved: jobIds.size,
    };
  } catch (error) {
    if (
      error instanceof AccountDeletionFailedError ||
      (error instanceof Error && error.message === "USER_NOT_FOUND")
    ) {
      throw error;
    }
    if (error instanceof Error) {
      throw new AccountDeletionFailedError(error.message, "unknown", true);
    }
    throw error;
  }
}

export async function resolveSessionForDeletion(
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SessionPayload | null> {
  return parseSessionCookie(req, env);
}