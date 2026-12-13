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

  it("Stripe webhook uses Web Request fetch (not bodyParser config)", () => {
    const webhookSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "../api/billing/webhook.ts"),
      "utf8",
    );
    assert.match(webhookSource, /async fetch\(request: Request\)/);
    assert.doesNotMatch(webhookSource, /bodyParser:\s*false/);
  });
});