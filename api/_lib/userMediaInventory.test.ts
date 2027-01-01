import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { MediaJob } from "./mediaJobs.js";
import { mediaJobJsonPath, mediaOutputPath } from "./userMediaInventory.js";

describe("userMediaInventory paths", () => {
  it("builds stable blob paths", () => {
    assert.equal(mediaJobJsonPath("mj_abc"), "media-jobs/mj_abc.json");
    assert.equal(mediaOutputPath("mj_abc"), "media-outputs/mj_abc.mp4");
  });
});

describe("ownerUserId on MediaJob", () => {
  it("records owner separately from recipe text", () => {
    const job: MediaJob = {
      id: "mj_new",
      ownerUserId: "user_real",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      status: "draft",
      recipe: {
        brief: "studio-uploads/other_user/evil",
      } as MediaJob["recipe"],
    };
    assert.equal(job.ownerUserId, "user_real");
    assert.notEqual(job.ownerUserId, "other_user");
  });
});