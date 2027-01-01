import type {
  EditRecipe,
  HouseExportTier,
  HouseRenderSection,
} from "@cntnt/edit-recipe";
import { get, put } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";
import { registerMediaJobOwner } from "./mediaJobOwners.js";
import { isBlobNotFoundError } from "./blobErrors.js";

export type MediaJobStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "succeeded"
  | "failed";

export interface MediaJob {
  id: string;
  /** Set on jobs created after owner tracking shipped; server also records media_job_owners. */
  ownerUserId?: string;
  /** Account generation when the job was claimed; blocks late renders after re-sign-up. */
  ownerAccountEpoch?: string;
  createdAt: string;
  updatedAt: string;
  status: MediaJobStatus;
  recipe: EditRecipe;
  recipeBlobUrl?: string;
  outputMp4Url?: string;
  /** Set after the export blob answers HEAD; avoids download 404 races. */
  downloadReady?: boolean;
  modalCallId?: string;
  error?: string;
  /** Last partial re-render request (hook | body | end). */
  renderSections?: HouseRenderSection[];
  exportTier?: HouseExportTier;
}

const memoryStore = new Map<string, MediaJob>();

function jobBlobPath(id: string): string {
  return `media-jobs/${id}.json`;
}

export function hasBlobToken(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.BLOB_READ_WRITE_TOKEN);
}

async function readJobFromBlob(id: string): Promise<MediaJob | undefined> {
  try {
    const result = await get(jobBlobPath(id), { access: blobAccess() });
    if (!result?.stream) return undefined;
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as MediaJob;
  } catch {
    return undefined;
  }
}

async function writeJob(job: MediaJob, env: NodeJS.ProcessEnv): Promise<MediaJob> {
  if (hasBlobToken(env)) {
    await put(jobBlobPath(job.id), JSON.stringify(job), {
      access: blobAccess(env),
      contentType: "application/json",
      allowOverwrite: true,
    });
  } else {
    memoryStore.set(job.id, job);
  }
  return job;
}

export async function createMediaJob(
  recipe: EditRecipe,
  env: NodeJS.ProcessEnv = process.env,
  owner?: { userId: string; accountEpoch?: string },
): Promise<MediaJob> {
  const id = `mj_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const ownerUserId = owner?.userId;
  const job: MediaJob = {
    id,
    ownerUserId,
    ownerAccountEpoch: owner?.accountEpoch,
    createdAt: now,
    updatedAt: now,
    status: "draft",
    recipe,
  };
  const written = await writeJob(job, env);
  if (ownerUserId) {
    await registerMediaJobOwner(id, ownerUserId, env);
  }
  return written;
}

const JOB_BLOB_READ_RETRIES = 6;
const JOB_BLOB_READ_RETRY_MS = 180;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Returns null when the job blob is missing; throws on transport or parse failures. */
export async function readMediaJobByIdStrict(
  id: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MediaJob | null> {
  if (!hasBlobToken(env)) {
    return memoryStore.get(id) ?? null;
  }
  try {
    const result = await get(jobBlobPath(id), { access: blobAccess(env) });
    if (!result?.stream) return null;
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as MediaJob;
  } catch (error) {
    if (isBlobNotFoundError(error)) return null;
    throw error;
  }
}

export async function getMediaJob(
  id: string,
  env: NodeJS.ProcessEnv = process.env,
  options?: { consistent?: boolean },
): Promise<MediaJob | undefined> {
  if (hasBlobToken(env)) {
    const attempts = options?.consistent ? JOB_BLOB_READ_RETRIES : 1;
    let last: MediaJob | undefined;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (attempt > 0) {
        await sleep(JOB_BLOB_READ_RETRY_MS * attempt);
      }
      const fromBlob = await readJobFromBlob(id);
      if (fromBlob) {
        last = fromBlob;
        if (
          !options?.consistent ||
          (fromBlob.status === "succeeded" &&
            fromBlob.downloadReady === true &&
            fromBlob.outputMp4Url)
        ) {
          return fromBlob;
        }
        if (
          fromBlob.status === "failed" ||
          fromBlob.status === "draft" ||
          fromBlob.status === "queued" ||
          fromBlob.status === "rendering"
        ) {
          return fromBlob;
        }
      }
    }
    if (last) return last;
  }
  return memoryStore.get(id);
}

export async function updateMediaJob(
  id: string,
  patch: Partial<Omit<MediaJob, "id" | "createdAt">>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MediaJob | undefined> {
  const existing = await getMediaJob(id, env);
  if (!existing) return undefined;
  const next: MediaJob = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await writeJob(next, env);
  return next;
}

export function hasModalCredentials(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.MODAL_TOKEN_ID?.trim() &&
      env.MODAL_TOKEN_SECRET?.trim() &&
      env.MODAL_RENDER_WEB_URL?.trim(),
  );
}