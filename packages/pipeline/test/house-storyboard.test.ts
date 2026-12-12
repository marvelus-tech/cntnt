import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseHouseReelProject } from "@cntnt/edit-recipe";
import {
  buildOutputStoryboard,
  computeHookEndSec,
  inferClipKindFromName,
} from "../src/reel/storyboardTimeline.js";

const __dir = dirname(fileURLToPath(import.meta.url));
const golden = parseHouseReelProject(
  JSON.parse(
    readFileSync(
      join(__dir, "../../edit-recipe/fixtures/house-reel-golden.json"),
      "utf8",
    ),
  ),
);

describe("house storyboard timeline (phase 10)", () => {
  it("infers screen and hook kinds from filenames", () => {
    assert.equal(inferClipKindFromName("broll/hook-sky.mov"), "hook");
    assert.equal(inferClipKindFromName("screen/chat-recording.mov"), "screen");
    assert.equal(inferClipKindFromName("walk.mov"), "broll");
  });

  it("hookEnd includes gap after last hook phrase", () => {
    const hookEnd = computeHookEndSec(golden.phrases);
    assert.ok(hookEnd > 0);
    const hookCount = golden.phrases.filter((p) => p.kind === "hook").length;
    assert.equal(hookCount, 2);
  });

  it("builds hook config and per-line shots on output timeline", () => {
    const hookEnd = computeHookEndSec(golden.phrases);
    const built = buildOutputStoryboard(
      golden.phrases,
      golden.sources.clips,
      golden.sources.stills,
    );
    const hookShot = built.shots.find((s) => s.type === "hook");
    assert.ok(hookShot);
    assert.equal(hookShot!.t0, 0);
    assert.equal(hookShot!.t1, hookEnd);
    assert.ok(built.hook);
    assert.equal(built.hook!.hookEnd, hookEnd);
    assert.equal(built.hook!.clip, "broll/sky.mov");
    assert.ok(
      built.shots.some((s) => s.type === "vid" && s.t0 >= hookEnd - 0.01),
    );
    assert.ok(built.endCard);
  });

  it("maps screen lines to sr when a screen clip is uploaded", () => {
    const phrases = [
      {
        id: "p1",
        src: "main",
        s: 0,
        e: 2,
        gapAfter: 0,
        text: "So I asked my bot for jobs",
        kind: "line" as const,
        approved: false,
      },
    ];
    const built = buildOutputStoryboard(
      phrases,
      [
        { id: "C1", file: "screen/chat.mov", kind: "screen" },
        { id: "C2", file: "walk.mov", kind: "broll" },
      ],
      [],
    );
    const sr = built.shots.find((s) => s.type === "sr");
    assert.ok(sr);
    assert.equal(sr!.speed, 0.6);
    assert.equal(sr!.clip, "C1");
  });
});