import type Stripe from "stripe";
import {
  beginAccountDeletion,
  finalizeDeletedAccount,
} from "./accountRegistry.js";
import {
  ensureDeletionInventory,
  type AccountDeletionInventory,
} from "./accountDeletionInventory.js";
import { hasPostgres, sql } from "./postgres.js";
import { resolveSessionCookie, type SessionPayload } from "./authSession.js";
import { getMediaJob, updateMediaJob } from "./mediaJobs.js";
import { getCreatorSubscription } from "./billingSubscriptions.js";
import { accountDeletionSchemaReady } from "./postgresSchema.js";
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
    readonly legacyUnverifiedJobIds?: string[],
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

async function applyDeletionInventory(
  inventory: AccountDeletionInventory,
  env: NodeJS.ProcessEnv,
): Promise<BlobPurgeStats> {
  let total: BlobPurgeStats = { scanned: 0, deleted: 0, notFound: 0 };

  const uniqueOutputs = new Set([
    ...inventory.outputPaths,
    ...inventory.outputUrls,
  ]);
  for (const ref of inventory.jobJsonPaths) {
    const outcome = await deleteBlobRefStrict(ref, env);
    if (outcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
    if (outcome === "not_found") total = { ...total, notFound: total.notFound + 1 };
  }
  for (const ref of uniqueOutputs) {
    const outcome = await deleteBlobRefStrict(ref, env);
    if (outcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
    if (outcome === "not_found") total = { ...total, notFound: total.notFound + 1 };
  }

  for (const prefix of inventory.blobPrefixes) {
    total = mergeStats(total, await deleteBlobPrefixStrict(prefix, env));
  }

  if (inventory.dropboxTokenPath) {
    const outcome = await deleteBlobRefStrict(inventory.dropboxTokenPath, env);
    if (outcome === "deleted") total = { ...total, deleted: total.deleted + 1 };
    if (outcome === "not_found") total = { ...total, notFound: total.notFound + 1 };
  }

  return total;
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
  legacyUnverifiedJobIds: string[];
}

export interface AccountDeletionOptions {
  stripe?: StripeSubscriptionCanceler | null;
}

export async function deleteAccountForUser(
  userId: string,
  email: string,
  env: NodeJS.ProcessEnv = process.env,
  options: AccountDeletionOptions = {},
): Promise<AccountDeletionResult> {
  if (!hasPostgres(env)) {
    throw new Error("POSTGRES_URL required for account deletion");
  }
  if (!(await accountDeletionSchemaReady(env))) {
    throw new AccountDeletionFailedError(
      "Account deletion requires database migrations 007 through 009. Run npm run db:migrate before deploy.",
      "migration",
      false,
    );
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
      await options.stripe.cancelSubscription(sub!.stripeSubscriptionId);
      subscriptionCancelled = true;
    }

    let inventory: AccountDeletionInventory;
    try {
      inventory = await ensureDeletionInventory(userId, email, env);
    } catch (error) {
      if (
        error instanceof Error &&
        "ownershipBlocked" in error &&
        Array.isArray((error as Error & { ownershipBlocked?: string[] }).ownershipBlocked)
      ) {
        throw new AccountDeletionFailedError(
          error.message,
          "ownership",
          false,
          (error as Error & { ownershipBlocked?: string[] }).ownershipBlocked,
        );
      }
      throw error;
    }
    await markJobsCancelledForDeletion(inventory.jobIds, env);

    let blob: BlobPurgeStats;
    try {
      blob = await applyDeletionInventory(inventory, env);
    } catch (error) {
      if (error instanceof BlobPurgeFailedError) {
        throw new AccountDeletionFailedError(
          error.message,
          "blob",
          true,
          error.failures.map((f) => f.ref),
          inventory.legacyUnverifiedJobIds,
        );
      }
      throw error;
    }

    await scrubFeedbackRows(userId, email, env);
    await finalizeDeletedAccount(userId, env);

    return {
      userId,
      blob,
      subscriptionCancelled,
      jobsRemoved: inventory.jobIds.length,
      legacyUnverifiedJobIds: inventory.legacyUnverifiedJobIds,
    };
  } catch (error) {
    if (
      error instanceof AccountDeletionFailedError ||
      (error instanceof Error && error.message === "USER_NOT_FOUND")
    ) {
      throw error;
    }
    if (error instanceof Error && error.message === "ACCOUNT_DELETION_MIGRATIONS_REQUIRED") {
      throw new AccountDeletionFailedError(error.message, "migration", false);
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
  return resolveSessionCookie(req, env);
}