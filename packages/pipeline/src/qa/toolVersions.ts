import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { moduleDirname } from "../node/moduleDir.js";

function resolveRepoRoot(): string | undefined {
  const dir = moduleDirname();
  return dir ? join(dir, "../../../..") : undefined;
}

export interface ToolVersionLock {
  schemaVersion: string;
  ffmpeg?: string;
  ffprobe?: string;
  node?: string;
  fasterWhisper?: string;
  fonts?: Record<string, string>;
  modalImage?: string;
  lockedAt?: string;
  notes?: string;
}

export function loadVersionLock(): ToolVersionLock | undefined {
  try {
    const repoRoot = resolveRepoRoot();
    if (!repoRoot) return undefined;
    const path = join(repoRoot, "tests/golden/versions.lock.json");
    return JSON.parse(readFileSync(path, "utf8")) as ToolVersionLock;
  } catch {
    return undefined;
  }
}

export function detectLocalFfmpegVersion(): string | undefined {
  try {
    const out = execFileSync("ffmpeg", ["-version"], { encoding: "utf8" });
    const line = out.split("\n")[0];
    const match = line?.match(/ffmpeg version (\S+)/);
    return match?.[1];
  } catch {
    return undefined;
  }
}

export function buildToolVersionsForManifest(
  extra?: Record<string, string>,
): Record<string, string> {
  const lock = loadVersionLock();
  const raw: Record<string, string | undefined> = {
    node: process.version,
    ffmpeg: detectLocalFfmpegVersion() ?? lock?.ffmpeg,
    fasterWhisper: lock?.fasterWhisper,
    ...lock?.fonts,
    ...extra,
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" && v.length > 0) out[k] = v;
  }
  return out;
}