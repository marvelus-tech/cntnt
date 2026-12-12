import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MediaIngestPlan } from "./mediaIngest.js";

export type AudioExtractStatus = "planned" | "ready" | "stub";

export interface AudioExtractResult {
  status: AudioExtractStatus;
  wavBytes?: Buffer;
  /** Local path when a worker wrote the file (ephemeral on Vercel). */
  wavPath?: string;
  error?: string;
}

export interface RunAudioExtractOptions {
  /** When false, only return planned status (no ffmpeg attempt). */
  tryFfmpeg?: boolean;
}

/**
 * Run 48 kHz mono extract when ffmpeg is on PATH (local dev, Modal worker).
 * On Vercel without ffmpeg, returns planned so a Modal job can run later.
 */
export async function runAudioExtract(
  plan: MediaIngestPlan,
  inputBytes: Buffer,
  inputName: string,
  options: RunAudioExtractOptions = {},
): Promise<AudioExtractResult> {
  if (options.tryFfmpeg === false) {
    return { status: "planned", wavPath: plan.audioExtractTarget };
  }

  const ffmpegOk = await commandExists("ffmpeg");
  if (!ffmpegOk) {
    return { status: "planned", wavPath: plan.audioExtractTarget };
  }

  const work = await mkdtemp(join(tmpdir(), "cntnt-audio-"));
  try {
    const safeName = inputName.replace(/[^\w.-]+/g, "_") || "input.bin";
    const inputPath = join(work, safeName);
    const outputPath = join(work, "out_48k.wav");
    await writeFile(inputPath, inputBytes);

    const args = [
      "-y",
      "-i",
      inputPath,
      "-ac",
      "1",
      "-ar",
      "48000",
      "-sample_fmt",
      "flt",
      outputPath,
    ];
    await execFile("ffmpeg", args);
    const wavBytes = await readFile(outputPath);
    return {
      status: "ready",
      wavBytes,
      wavPath: plan.audioExtractTarget,
    };
  } catch (e) {
    return {
      status: "stub",
      wavPath: plan.audioExtractTarget,
      error: e instanceof Error ? e.message : "ffmpeg extract failed",
    };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function commandExists(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

function execFile(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}`));
    });
  });
}