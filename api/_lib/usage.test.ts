import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { usageEventToRow } from "./usage.js";

describe("usageEventToRow", () => {
  it("persists credits_charged defaulting to zero", () => {
    const row = usageEventToRow({
      userId: "usr_1",
      runId: "run_abc",
      model: "grok-4-1-fast-non-reasoning",
      inputTokens: 100,
      outputTokens: 200,
      stub: false,
      source: "web",
    });
    assert.equal(row.credits_charged, 0);
  });

  it("floors credits_charged to non-negative integers", () => {
    const row = usageEventToRow({
      userId: "usr_1",
      runId: "run_abc",
      model: "grok-4-1-fast-non-reasoning",
      inputTokens: 0,
      outputTokens: 0,
      stub: false,
      source: "api",
      creditsCharged: 12.9,
    });
    assert.equal(row.credits_charged, 12);
  });
});