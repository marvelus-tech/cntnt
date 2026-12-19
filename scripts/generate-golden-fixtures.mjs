#!/usr/bin/env node
/**
 * Generate small lavfi golden inputs under tests/golden/fixtures/.
 * Safe to re-run; overwrites generated media.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "tests/golden/fixtures");

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: "inherit" });
}

mkdirSync(outDir, { recursive: true });

run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:duration=1.2",
  "-c:a",
  "libopus",
  "-b:a",
  "32k",
  join(outDir, "voice-opus-webm.webm"),
]);

run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=330:duration=1.2",
  "-ac",
  "1",
  "-ar",
  "48000",
  join(outDir, "voice-48k-mono.wav"),
]);

// WebM mux only allows VP8/VP9/AV1; H.264 smoke uses Matroska (same Studio sniff path).
run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x224466:s=640x360:d=1.5:r=30",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-an",
  join(outDir, "smoke-h264-container.mkv"),
]);

run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x331122:s=1920x1080:d=1:r=30",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-metadata:s:v:0",
  "rotate=90",
  "-an",
  join(outDir, "rotated-hevc-iphone.mov"),
]);

run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=300:duration=2",
  "-ac",
  "1",
  "-ar",
  "48000",
  join(outDir, "voice-main-take.wav"),
]);

run("ffmpeg", [
  "-y",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=500:duration=1",
  "-ac",
  "1",
  "-ar",
  "48000",
  join(outDir, "voice-outro-take.wav"),
]);

const index = {
  schemaVersion: "1.0.0",
  fixtures: [
    {
      id: "voice-opus-webm",
      path: "voice-opus-webm.webm",
      role: "voice",
      description: "Opus voice (lavfi sine); mic-style WebM regression",
    },
    {
      id: "voice-wav",
      path: "voice-48k-mono.wav",
      role: "voice",
      description: "48 kHz mono WAV for energy cuts / STT",
    },
    {
      id: "smoke-h264-webm",
      path: "smoke-h264-container.mkv",
      role: "clip",
      description:
        "H.264 Matroska clip (legacy smoke shape; WebM mux cannot hold H.264)",
    },
    {
      id: "rotated-hevc-iphone",
      path: "rotated-hevc-iphone.mov",
      role: "clip",
      description: "Landscape encode with rotate metadata (portrait export)",
      ffprobeFixture: "rotated-hevc-iphone.ffprobe.json",
    },
    {
      id: "main-outro-pair",
      paths: ["voice-main-take.wav", "voice-outro-take.wav"],
      role: "voice",
      description: "Main take + outro pairing for assembly EDL",
    },
  ],
};

writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 2));

const ffprobeRotated = {
  format: { duration: "1.0" },
  streams: [
    {
      codec_type: "video",
      codec_name: "h264",
      width: 1920,
      height: 1080,
      r_frame_rate: "30/1",
      side_data_list: [{ rotation: -90 }],
    },
  ],
};

writeFileSync(
  join(outDir, "rotated-hevc-iphone.ffprobe.json"),
  JSON.stringify(ffprobeRotated, null, 2),
);

let ffmpegVersion = "unknown";
try {
  ffmpegVersion =
    execFileSync("ffmpeg", ["-version"], { encoding: "utf8" }).split("\n")[0] ??
    "unknown";
} catch {
  /* optional */
}

writeFileSync(
  join(root, "tests/golden/versions.lock.json"),
  JSON.stringify(
    {
      schemaVersion: "1.0.0",
      ffmpeg: ffmpegVersion.replace(/^ffmpeg version\s+/, "").split(" ")[0],
      fasterWhisper: "1.2.1",
      fonts: {
        inter: "google/fonts ofl/inter variable",
        instrumentSerifItalic:
          "google/fonts ofl/instrumentserif InstrumentSerif-Italic.ttf",
      },
      modalImage: "cntnt-render (see apps/render-worker/modal_app.py)",
      lockedAt: new Date().toISOString(),
      notes: "Regenerate with: node scripts/generate-golden-fixtures.mjs",
    },
    null,
    2,
  ),
);

console.log("Golden fixtures written to", outDir);