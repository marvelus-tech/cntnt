import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { parseFfprobeJson } from "../src/reel/ffprobeParse.js";
import { loadVersionLock } from "../src/qa/toolVersions.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const goldenRoot = join(repoRoot, "tests/golden");
const fixtures = join(goldenRoot, "fixtures");

describe("golden fixtures catalog", () => {
  it("lists five harness inputs", () => {
    const index = JSON.parse(
      readFileSync(join(fixtures, "index.json"), "utf8"),
    ) as { fixtures: unknown[] };
    assert.equal(index.fixtures.length, 5);
  });

  it("parses rotated iPhone ffprobe fixture", () => {
    const raw = JSON.parse(
      readFileSync(join(fixtures, "rotated-hevc-iphone.ffprobe.json"), "utf8"),
    );
    const probe = parseFfprobeJson("broll/rotated.mov", raw);
    assert.equal(probe.rotation, -90);
    assert.equal(probe.probeSource, "ffprobe");
  });

  it("loads versions.lock.json", () => {
    const lock = loadVersionLock();
    assert.ok(lock?.schemaVersion);
    assert.ok(lock?.fasterWhisper);
  });

  it("committed media files exist when present in repo", () => {
    const index = JSON.parse(
      readFileSync(join(fixtures, "index.json"), "utf8"),
    ) as { fixtures: Array<{ path?: string; paths?: string[] }> };
    for (const fx of index.fixtures) {
      for (const rel of fx.paths ?? [fx.path].filter(Boolean)) {
        const full = join(fixtures, rel!);
        assert.ok(
          existsSync(full),
          `missing golden fixture ${rel} (run node scripts/generate-golden-fixtures.mjs)`,
        );
      }
    }
  });
});