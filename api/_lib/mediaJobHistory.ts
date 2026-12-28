import type { EditRecipe } from "@cntnt/edit-recipe";
import { get, put } from "@vercel/blob";
import { blobAccess } from "./blobAccess.js";
import { hasBlobToken } from "./mediaJobs.js";
import { userMayPersistMedia } from "./accountRegistry.js";

export interface StudioExportListItem {
  jobId: string;
  createdAt: string;
  labelPreview: string;
  outputMp4Url: string;
}

const memoryExports = new Map<string, StudioExportListItem[]>();

function exportsIndexPath(userId: string): string {
  return `media-jobs/${userId}/exports-index.json`;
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

async function writeJson(
  pathname: string,
  data: unknown,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  if (hasBlobToken(env)) {
    await put(pathname, JSON.stringify(data), {
      access: blobAccess(env),
      contentType: "application/json",
      allowOverwrite: true,
    });
  }
}

export function studioExportLabelPreview(recipe: EditRecipe): string {
  const phrases = recipe.houseProject?.phrases ?? [];
  const hookPhrase = phrases.find((p) => p.kind === "hook") ?? phrases[0];
  if (hookPhrase?.text?.trim()) {
    return hookPhrase.text.trim().slice(0, 160);
  }
  return "Studio reel export";
}

export function isHouseStudioExportRecipe(recipe: EditRecipe): boolean {
  return Boolean(recipe.houseProject);
}

/** Record a succeeded house export for the signed-in user (Your work list). */
export async function appendStudioExport(
  userId: string,
  item: StudioExportListItem,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  if (!(await userMayPersistMedia(userId, env))) return;

  const nextItem: StudioExportListItem = {
    jobId: item.jobId,
    createdAt: item.createdAt,
    labelPreview: item.labelPreview.trim() || "Studio reel export",
    outputMp4Url: item.outputMp4Url,
  };

  if (hasBlobToken(env)) {
    const index =
      (await readJson<StudioExportListItem[]>(exportsIndexPath(userId))) ?? [];
    const next = [
      nextItem,
      ...index.filter((row) => row.jobId !== nextItem.jobId),
    ].slice(0, 40);
    await writeJson(exportsIndexPath(userId), next, env);
    return;
  }

  const list = memoryExports.get(userId) ?? [];
  memoryExports.set(
    userId,
    [nextItem, ...list.filter((row) => row.jobId !== nextItem.jobId)].slice(
      0,
      40,
    ),
  );
}

export async function listStudioExports(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<StudioExportListItem[]> {
  if (hasBlobToken(env)) {
    return (await readJson<StudioExportListItem[]>(exportsIndexPath(userId))) ?? [];
  }
  return memoryExports.get(userId) ?? [];
}