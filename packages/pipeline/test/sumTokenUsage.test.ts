import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sumTokenUsage } from "../src/generate.js";

describe("sumTokenUsage", () => {
  it("returns undefined when both sides missing", () => {
    assert.equal(sumTokenUsage(undefined, undefined), undefined);
  });

  it("sums caption and recipe Grok usage", () => {
    const merged = sumTokenUsage(
      { inputTokens: 100, outputTokens: 50, latencyMs: 10 },
      { inputTokens: 200, outputTokens: 80, latencyMs: 20 },
    );
    assert.deepEqual(merged, {
      inputTokens: 300,
      outputTokens: 130,
      latencyMs: 30,
    });
  });
});