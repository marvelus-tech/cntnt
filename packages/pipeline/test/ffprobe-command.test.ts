import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  buildFfprobeJsonArgs,
  FFPROBE_STREAM_SHOW_ENTRIES,
} from "../src/reel/ffprobeRun.js";

function commandExists(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

function execFfprobe(args: string[]): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn("ffprobe", args, { stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    child.stdout?.on("data", (c: Buffer) => chunks.push(c));
    child.on("close", (code) => {
      resolve({ code: code ?? 1, stdout: Buffer.concat(chunks).toString("utf8") });
    });
  });
}

describe("ffprobe command args", () => {
  it("does not request invalid rotation show_entries keys", () => {
    assert.ok(!FFPROBE_STREAM_SHOW_ENTRIES.includes("rotation"));
    assert.ok(!FFPROBE_STREAM_SHOW_ENTRIES.includes("side_data"));
  });

  it("runs ffprobe with buildFfprobeJsonArgs on a tiny sample", async (t) => {
    if (!(await commandExists("ffprobe"))) {
      t.skip("ffprobe not installed");
      return;
    }
    const work = await mkdtemp(join(tmpdir(), "cntnt-ffprobe-cmd-"));
    try {
      const path = join(work, "tone.wav");
      const sampleRate = 48_000;
      const durationSec = 0.25;
      const frames = Math.floor(sampleRate * durationSec);
      const data = Buffer.alloc(frames * 2);
      const header = Buffer.alloc(44);
      header.write("RIFF", 0);
      header.writeUInt32LE(36 + data.length, 4);
      header.write("WAVE", 8);
      header.write("fmt ", 12);
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20);
      header.writeUInt16LE(1, 22);
      header.writeUInt32LE(sampleRate, 24);
      header.writeUInt32LE(sampleRate * 2, 28);
      header.writeUInt16LE(2, 32);
      header.writeUInt16LE(16, 34);
      header.write("data", 36);
      header.writeUInt32LE(data.length, 40);
      await writeFile(path, Buffer.concat([header, data]));

      const { code, stdout } = await execFfprobe(buildFfprobeJsonArgs(path));
      assert.equal(code, 0);
      const json = JSON.parse(stdout) as { format?: { duration?: string } };
      assert.ok(Number(json.format?.duration) > 0);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  });
});