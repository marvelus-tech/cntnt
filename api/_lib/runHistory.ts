import { del, get, put } from "@vercel/blob";
import type { EditRecipe, PipelineRunManifest } from "@cntnt/edit-recipe";
import { blobAccess } from "./blobAccess.js";
import { hasBlobToken } from "./mediaJobs.js";
export interface RunOwner {
  userId: string;
  email: string;
}

export interface RunRecord {
  runId: string;
  userId: string;
  email: string;
  createdAt: string;
  briefPreview: string;
  captionPreview: string;
  recipe?: EditRecipe;
  caption?: {
    platform: "instagram";
    caption: string;
    hashtagsBlock: string;
    charCount: number;
  };
  model?: string;
  stub?: boolean;
  pipelineRunManifest?: PipelineRunManifest;
}

const memoryRuns = new Map<string, RunRecord[]>();

function indexPath(userId: string): string {
  return `runs/${userId}/index.json`;
}

function runPath(userId: string, runId: string): string {
  return `runs/${userId}/${runId}.json`;
}

async function readJson<T>(pathname: string): Promise<T | undefined> {
  try {
    const result = await get(pathname, { access: blobAccess() });
    if (!result?.stream) return undefined;
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}

async function writeJson(pathname: string, data: unknown, env: NodeJS.ProcessEnv) {
  if (hasBlobToken(env)) {
    await put(pathname, JSON.stringify(data), {
      access: blobAccess(env),
      contentType: "application/json",
      allowOverwrite: true,
    });
  }
}

export async function appendRun(
  owner: RunOwner,
  record: Omit<RunRecord, "userId" | "email">,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunRecord> {
  const full: RunRecord = {
    ...record,
    userId: owner.userId,
    email: owner.email,
  };

  if (hasBlobToken(env)) {
    const index =
      (await readJson<Array<{ runId: string; createdAt: string; briefPreview: string; captionPreview: string }>>(
        indexPath(owner.userId),
      )) ?? [];
    const nextIndex = [
      {
        runId: full.runId,
        createdAt: full.createdAt,
        briefPreview: full.briefPreview,
        captionPreview: full.captionPreview,
      },
      ...index.filter((r) => r.runId !== full.runId),
    ].slice(0, 40);
    await writeJson(runPath(owner.userId, full.runId), full, env);
    await writeJson(indexPath(owner.userId), nextIndex, env);
    return full;
  }

  const list = memoryRuns.get(owner.userId) ?? [];
  memoryRuns.set(
    owner.userId,
    [full, ...list.filter((r) => r.runId !== full.runId)].slice(0, 40),
  );
  return full;
}

export interface RunListItem {
  runId: string;
  createdAt: string;
  briefPreview: string;
  captionPreview: string;
}

export async function listRuns(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunListItem[]> {
  if (hasBlobToken(env)) {
    const index =
      (await readJson<RunListItem[]>(indexPath(userId))) ?? [];
    return index;
  }
  return (memoryRuns.get(userId) ?? []).map((r) => ({
    runId: r.runId,
    createdAt: r.createdAt,
    briefPreview: r.briefPreview,
    captionPreview: r.captionPreview,
  }));
}

export async function getRun(
  userId: string,
  runId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunRecord | undefined> {
  if (hasBlobToken(env)) {
    return readJson<RunRecord>(runPath(userId, runId));
  }
  return memoryRuns.get(userId)?.find((r) => r.runId === runId);
}

export async function updateRun(
  userId: string,
  runId: string,
  patch: Partial<Pick<RunRecord, "recipe" | "caption" | "pipelineRunManifest">>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunRecord | undefined> {
  const existing = await getRun(userId, runId, env);
  if (!existing || existing.userId !== userId) return undefined;
  const next: RunRecord = { ...existing, ...patch };

  if (hasBlobToken(env)) {
    await writeJson(runPath(userId, runId), next, env);
    return next;
  }

  const list = memoryRuns.get(userId) ?? [];
  memoryRuns.set(
    userId,
    list.map((r) => (r.runId === runId ? next : r)),
  );
  return next;
}

export async function renameRun(
  userId: string,
  runId: string,
  briefPreview: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RunListItem | undefined> {
  const trimmed = briefPreview.trim();
  if (!trimmed) return undefined;

  const existing = await getRun(userId, runId, env);
  if (!existing || existing.userId !== userId) return undefined;

  const next: RunRecord = { ...existing, briefPreview: trimmed };

  if (hasBlobToken(env)) {
    await writeJson(runPath(userId, runId), next, env);
    const index =
      (await readJson<RunListItem[]>(indexPath(userId))) ?? [];
    const nextIndex = index.map((row) =>
      row.runId === runId ? { ...row, briefPreview: trimmed } : row,
    );
    await writeJson(indexPath(userId), nextIndex, env);
    return nextIndex.find((row) => row.runId === runId);
  }

  const list = memoryRuns.get(userId) ?? [];
  memoryRuns.set(
    userId,
    list.map((r) => (r.runId === runId ? next : r)),
  );
  return {
    runId: next.runId,
    createdAt: next.createdAt,
    briefPreview: next.briefPreview,
    captionPreview: next.captionPreview,
  };
}

export async function deleteRun(
  userId: string,
  runId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  const existing = await getRun(userId, runId, env);
  if (!existing || existing.userId !== userId) return false;

  if (hasBlobToken(env)) {
    try {
      await del(runPath(userId, runId));
    } catch {
      /* blob may already be gone */
    }
    const index =
      (await readJson<RunListItem[]>(indexPath(userId))) ?? [];
    await writeJson(
      indexPath(userId),
      index.filter((row) => row.runId !== runId),
      env,
    );
    return true;
  }

  const list = memoryRuns.get(userId) ?? [];
  memoryRuns.set(
    userId,
    list.filter((r) => r.runId !== runId),
  );
  return true;
}