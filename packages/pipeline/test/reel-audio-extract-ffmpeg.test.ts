import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { planAudioExtract } from "../src/reel/mediaIngest.js";
import { runAudioExtract } from "../src/reel/audioExtract.js";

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

describe("runAudioExtract PCM encode (ffmpeg)", () => {
  it("MP3 → 48 kHz f32 WAV on primary path", async (t) => {
    if (!(await commandExists("ffmpeg"))) {
      t.skip("ffmpeg not on PATH");
      return;
    }
    const work = await mkdtemp(join(tmpdir(), "cntnt-mp3-primary-"));
    try {
      const mp3Path = join(work, "tone.mp3");
      await execFile("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=0.2",
        "-c:a",
        "libmp3lame",
        mp3Path,
      ]);
      const mp3 = await readFile(mp3Path);
      const plan = planAudioExtract(mp3Path, join(work, "main_48k.wav"));
      assert.match(plan.extractCommand, /pcm_f32le/);
      const out = await runAudioExtract(plan, mp3, "tone.mp3", {
        plainExtract: true,
      });
      assert.equal(out.status, "ready");
      assert.ok(out.wavBytes && out.wavBytes.length > 44);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  });

  it("MP3 → WAV uses basic chain when stage-1 filter is unavailable", async (t) => {
    if (!(await commandExists("ffmpeg"))) {
      t.skip("ffmpeg not on PATH");
      return;
    }
    const work = await mkdtemp(join(tmpdir(), "cntnt-mp3-fallback-"));
    try {
      const mp3Path = join(work, "tone.mp3");
      await execFile("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=0.2",
        "-c:a",
        "libmp3lame",
        mp3Path,
      ]);
      const mp3 = await readFile(mp3Path);
      const plan = planAudioExtract(mp3Path, join(work, "main_48k.wav"));
      const out = await runAudioExtract(plan, mp3, "tone.mp3", {
        houseAudioPresetEnv: { SOSHL_HOUSE_AUDIO_PRESET: "soshl_house_voice_v2" },
        rnnoiseModelsDir: "/nonexistent/rnnoise",
      });
      assert.equal(out.status, "ready");
      assert.ok(out.wavBytes && out.wavBytes.length > 44);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  });
});