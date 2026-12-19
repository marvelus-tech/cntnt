#!/usr/bin/env node
/**
 * Integration golden QA (requires ffmpeg). Gated by RUN_GOLDEN=1 in CI.
 */
if (process.env.RUN_GOLDEN !== "1") {
  console.log(
    "Skipping ffmpeg golden integration (set RUN_GOLDEN=1 to run scripts/run-golden-qa.mjs).",
  );
  process.exit(0);
}

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests/golden/fixtures");

function ffprobeJson(mediaPath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,sample_rate",
      "-of",
      "json",
      mediaPath,
    ],
    { encoding: "utf8" },
  );
  return JSON.parse(out);
}

const failures = [];

const index = JSON.parse(
  readFileSync(join(fixtures, "index.json"), "utf8"),
);

for (const fx of index.fixtures) {
  const paths = fx.paths ?? [fx.path];
  for (const rel of paths) {
    const full = join(fixtures, rel);
    if (!existsSync(full)) {
      failures.push(`missing fixture ${rel}`);
      continue;
    }
    if (fx.role === "voice" && rel.endsWith(".wav")) {
      continue;
    }
    if (rel.endsWith(".webm") || rel.endsWith(".mov") || rel.endsWith(".mkv")) {
      const probe = ffprobeJson(full);
      const video = probe.streams?.find((s) => s.codec_type === "video");
      if (video && fx.id === "smoke-h264-webm") {
        if (video.codec_name !== "h264") {
          failures.push(`${rel}: expected h264 got ${video.codec_name}`);
        }
      }
    }
  }
}

const sampleMp4 = join(fixtures, "golden-sample-portrait.mp4");
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1080x1920:rate=30",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=2",
    "-t",
    "2",
    "-c:v",
    "libx264",
    "-profile:v",
    "high",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-ar",
    "48000",
    "-b:a",
    "128k",
    sampleMp4,
  ],
  { stdio: "inherit" },
);

const probeSample = ffprobeJson(sampleMp4);
const v = probeSample.streams?.find((s) => s.codec_type === "video");
const a = probeSample.streams?.find((s) => s.codec_type === "audio");
if (v?.width !== 1080 || v?.height !== 1920) {
  failures.push("golden-sample-portrait: wrong dimensions");
}
if (v?.codec_name !== "h264" || v?.pix_fmt !== "yuv420p") {
  failures.push("golden-sample-portrait: bad video codec/pix_fmt");
}
if (a?.codec_name !== "aac" || String(a?.sample_rate) !== "48000") {
  failures.push("golden-sample-portrait: bad audio");
}

if (failures.length) {
  console.error("Golden QA failures:\n", failures.join("\n"));
  process.exit(1);
}
console.log("Golden integration QA passed.");