import type { EditRecipe } from "@cntnt/edit-recipe";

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
  modalCallId?: string;
  error?: string;
}

const store = new Map<string, MediaJob>();

export function createMediaJob(recipe: EditRecipe): MediaJob {
  const id = `mj_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const job: MediaJob = {
    id,
    createdAt: now,
    updatedAt: now,
    status: "draft",
    recipe,
  };
  store.set(id, job);
  return job;
}

export function getMediaJob(id: string): MediaJob | undefined {
  return store.get(id);
}

export function updateMediaJob(
  id: string,
  patch: Partial<Omit<MediaJob, "id" | "createdAt">>,
): MediaJob | undefined {
  const existing = store.get(id);
  if (!existing) return undefined;
  const next: MediaJob = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  store.set(id, next);
  return next;
}

export function hasModalCredentials(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.MODAL_TOKEN_ID && env.MODAL_TOKEN_SECRET);
}

export function hasBlobToken(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.BLOB_READ_WRITE_TOKEN);
}