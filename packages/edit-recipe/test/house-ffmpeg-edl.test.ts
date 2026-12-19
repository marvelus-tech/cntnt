import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  HOUSE_PORTRAIT_SCALE_CROP,
  buildHouseShotFfmpegPlans,
  houseFfmpegRotationFilter,
  houseH264EncodeArgs,
  housePortraitVideoFilterChain,
} from "../src/houseFfmpegEdl.js";
import {
  SOSHL_HOUSE_BROLL_GRADE,
  parseHouseReelProject,
} from "../src/houseReel.js";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../fixtures");

describe("house ffmpeg EDL (phase 3 export)", () => {
  it("builds portrait vf with grade and fps", () => {
    const vf = housePortraitVideoFilterChain(SOSHL_HOUSE_BROLL_GRADE);
    assert.match(vf, new RegExp(HOUSE_PORTRAIT_SCALE_CROP));
    assert.match(vf, /fps=30/);
    assert.match(vf, /eq=contrast=1.08/);
  });

  it("inserts transpose before scale when rotation metadata is -90", () => {
    const vf = housePortraitVideoFilterChain(SOSHL_HOUSE_BROLL_GRADE, undefined, -90);
    assert.equal(houseFfmpegRotationFilter(-90), "transpose=2");
    assert.match(vf, /transpose=2/);
    assert.ok(vf.indexOf("transpose=2") < vf.indexOf("scale=1080"));
  });

  it("maps golden fixture shots to trim plans", () => {
    const house = parseHouseReelProject(
      JSON.parse(readFileSync(join(fixtures, "house-reel-golden.json"), "utf8")),
    );
    const clipLocalPaths = new Map([
      ["C_hook", "/tmp/sky.mov"],
      ["C2", "/tmp/walk.mov"],
      ["broll/sky.mov", "/tmp/sky.mov"],
    ]);
    const plans = buildHouseShotFfmpegPlans({
      house,
      clipLocalPaths,
      bodyGrade: SOSHL_HOUSE_BROLL_GRADE,
      sectionEndStart: 8.5,
    });
    assert.equal(plans.length, 2);
    assert.equal(plans[0]!.section, "hook");
    assert.equal(plans[0]!.ss, 0.25);
    assert.equal(plans[0]!.durationSec, 4.9);
    assert.equal(plans[1]!.inputPath, "/tmp/walk.mov");
    assert.equal(plans[1]!.ss, 1);
  });

  it("emits H.264 High yuv420p encode flags", () => {
    const args = houseH264EncodeArgs(15);
    assert.ok(args.includes("libx264"));
    assert.ok(args.includes("high"));
    assert.ok(args.includes("yuv420p"));
    assert.equal(args[args.indexOf("-crf") + 1], "15");
    assert.equal(args[args.indexOf("-r") + 1], "30");
  });
});