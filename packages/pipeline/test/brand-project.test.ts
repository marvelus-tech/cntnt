import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import type { ReelProjectDocument } from "../src/types.js";

const fixturePath = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "fixtures",
  "soshl-house-brand-project.json",
);

describe("soshl-house brand project fixture", () => {
  it("matches section 11 brand + sources stub shape", () => {
    const doc = JSON.parse(readFileSync(fixturePath, "utf8")) as ReelProjectDocument;
    assert.equal(doc.brand.textColor, "#EFEAD8");
    assert.equal(doc.brand.accent, "#C8F55A");
    assert.equal(doc.brand.ink, "#10110E");
    assert.ok(doc.sources.voice?.length);
    assert.ok(doc.sources.clips?.length);
    assert.ok(doc.sources.stills?.length);
  });
});