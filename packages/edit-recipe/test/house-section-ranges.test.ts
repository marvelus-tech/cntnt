import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  parseHouseReelProject,
  resolveHouseSectionRanges,
} from "../src/houseReel.js";

const fixtures = join(
  dirname(fileURLToPath(import.meta.url)),
  "../fixtures",
);

describe("resolveHouseSectionRanges", () => {
  it("splits golden fixture hook/body/end from EDL", () => {
    const project = parseHouseReelProject(
      JSON.parse(readFileSync(join(fixtures, "house-reel-golden.json"), "utf8")),
    );
    const ranges = resolveHouseSectionRanges(project, 68);
    const hook = ranges.find((r) => r.section === "hook")!;
    const body = ranges.find((r) => r.section === "body")!;
    const end = ranges.find((r) => r.section === "end")!;
    assert.equal(hook.startSec, 0);
    assert.equal(hook.endSec, 4.9);
    assert.equal(body.startSec, 4.9);
    assert.equal(end.startSec, 67.4);
    assert.equal(end.endSec, 68);
  });
});