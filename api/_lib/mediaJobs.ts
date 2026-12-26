import type {
  EditRecipe,
  HouseExportTier,
  HouseRenderSection,
} from "@cntnt/edit-recipe";
import { get, put } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";

export type MediaJobStatus =
  | "draft"
  | "queued"
  | "rendering"
  | "succeeded"
  | "failed";

export interface MediaJob {
  id: string;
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
): Promise<MediaJob> {
  const id = `mj_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const job: MediaJob = {
    id,
    createdAt: now,
    updatedAt: now,
    status: "draft",
    recipe,
  };
  return writeJob(job, env);
}

export async function getMediaJob(
  id: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MediaJob | undefined> {
  if (hasBlobToken(env)) {
    const fromBlob = await readJobFromBlob(id);
    if (fromBlob) return fromBlob;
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