import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  mediaJobBelongsToUser,
  recipeJsonBelongsToUser,
} from "./userMediaInventory.js";
import type { MediaJob } from "./mediaJobs.js";

describe("userMediaInventory ownership", () => {
  const userId = "user_abc123";

  it("detects user paths inside recipe JSON", () => {
    assert.equal(
      recipeJsonBelongsToUser(
        { clips: [{ url: "https://x/studio-uploads/user_abc123/voice.webm" }] },
        userId,
      ),
      true,
    );
    assert.equal(
      recipeJsonBelongsToUser({ clips: [{ url: "https://x/studio-uploads/other/voice.webm" }] }, userId),
      false,
    );
  });

  it("trusts database-backed job ids without path markers", () => {
    const trusted = new Set(["mj_trusted01"]);
    const job: MediaJob = {
      id: "mj_trusted01",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      status: "succeeded",
      recipe: { version: 1 } as MediaJob["recipe"],
    };
    assert.equal(mediaJobBelongsToUser(job, userId, trusted), true);
  });

  it("rejects unrelated jobs without trusted id or user paths", () => {
    const job: MediaJob = {
      id: "mj_other99",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      status: "draft",
      recipe: { version: 1 } as MediaJob["recipe"],
    };
    assert.equal(mediaJobBelongsToUser(job, userId, new Set()), false);
  });
});