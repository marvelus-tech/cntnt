import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendRun,
  deleteRun,
  listRuns,
  renameRun,
} from "./runHistory.js";

const owner = { userId: "user_overflow_test", email: "test@example.com" };

describe("runHistory rename and delete (memory)", () => {
  it("renames briefPreview and removes run from list", async () => {
    const env = {} as NodeJS.ProcessEnv;
    const runId = `run_${Date.now()}`;
    await appendRun(
      owner,
      {
        runId,
        createdAt: new Date().toISOString(),
        briefPreview: "Before title",
        captionPreview: "caption",
      },
      env,
    );

    const renamed = await renameRun(owner.userId, runId, "  After title  ", env);
    assert.equal(renamed?.briefPreview, "After title");

    const listed = await listRuns(owner.userId, env);
    assert.ok(listed.some((r) => r.runId === runId && r.briefPreview === "After title"));

    assert.equal(await renameRun(owner.userId, runId, "   ", env), undefined);

    const deleted = await deleteRun(owner.userId, runId, env);
    assert.equal(deleted, true);
    const after = await listRuns(owner.userId, env);
    assert.ok(!after.some((r) => r.runId === runId));
  });
});