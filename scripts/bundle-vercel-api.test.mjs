import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), "bundle-vercel-api.mjs");
const scriptSource = readFileSync(scriptPath, "utf8");

describe("bundle-vercel-api stub preserves Vercel config", () => {
  it("emits bodyParser false when source disables parsing", () => {
    assert.match(scriptSource, /bodyParser:\s*false/);
    assert.match(scriptSource, /vercelConfigStubFromSource/);
    assert.match(scriptSource, /stubBody\(bundleRel, source\)/);
  });
});