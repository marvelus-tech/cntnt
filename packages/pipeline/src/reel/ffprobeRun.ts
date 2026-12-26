import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MediaProbeResult } from "./mediaIngest.js";
import { parseFfprobeJson } from "./ffprobeParse.js";
import { probeMediaMetadata } from "./mediaIngest.js";

/** Stream keys for -show_entries (rotation is read from full -show_streams JSON). */
export const FFPROBE_STREAM_SHOW_ENTRIES =
  "stream=index,codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,sample_rate,channels";

export const FFPROBE_FORMAT_SHOW_ENTRIES =
  "format=duration,format_name,size,bit_rate";

export function buildFfprobeJsonArgs(inputPath: string): string[] {
  return [
    "-v",
    "error",
    "-show_entries",
    FFPROBE_STREAM_SHOW_ENTRIES,
    "-show_entries",
    FFPROBE_FORMAT_SHOW_ENTRIES,
    "-show_streams",
    "-show_format",
    "-of",
    "json",
    inputPath,
  ];
}

export async function commandExists(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

export async function runLocalFfprobe(
  inputBytes: Buffer,
  logicalPath: string,
): Promise<MediaProbeResult | undefined> {
  if (!(await commandExists("ffprobe")) || !inputBytes.length) {
    return undefined;
  }
  const work = await mkdtemp(join(tmpdir(), "cntnt-probe-"));
  try {
    const safeName = logicalPath.replace(/^.*\//, "").replace(/[^\w.-]+/g, "_") || "input.bin";
    const inputPath = join(work, safeName);
    await writeFile(inputPath, inputBytes);
    const json = await execFfprobeJson(inputPath);
    if (!json) return undefined;
    return parseFfprobeJson(logicalPath, json);
  } catch {
    return undefined;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function execFfprobeJson(inputPath: string): Promise<Record<string, unknown> | undefined> {
  const args = buildFfprobeJsonArgs(inputPath);
  const stdout = await execFileCapture("ffprobe", args);
  if (!stdout) return undefined;
  return JSON.parse(stdout) as Record<string, unknown>;
}

function execFileCapture(cmd: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    child.stdout?.on("data", (c: Buffer) => chunks.push(c));
    child.on("error", () => resolve(undefined));
    child.on("close", (code) => {
      if (code !== 0) resolve(undefined);
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
  });
}

/** Local ffprobe → Modal probe (caller) → path heuristic. */
export function probeFromFfprobeJsonOrInfer(
  path: string,
  ffprobeJson?: Record<string, unknown>,
): MediaProbeResult {
  if (ffprobeJson) return parseFfprobeJson(path, ffprobeJson);
  return { ...probeMediaMetadata(path), probeSource: "infer" };
}