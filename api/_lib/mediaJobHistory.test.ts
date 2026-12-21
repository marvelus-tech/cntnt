import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EditRecipe } from "@cntnt/edit-recipe";
import {
  appendStudioExport,
  listStudioExports,
  studioExportLabelPreview,
} from "./mediaJobHistory.js";

describe("mediaJobHistory (memory)", () => {
  it("lists completed studio exports for Your work", async () => {
    const env = {} as NodeJS.ProcessEnv;
    const userId = `user_exports_${Date.now()}`;
    const jobId = "mj_list_test";

    await appendStudioExport(
      userId,
      {
        jobId,
        createdAt: new Date().toISOString(),
        labelPreview: "My hook line",
        outputMp4Url: "https://blob.example/reel.mp4",
      },
      env,
    );

    const listed = await listStudioExports(userId, env);
    assert.equal(listed.length, 1);
    assert.equal(listed[0]?.jobId, jobId);
    assert.equal(listed[0]?.outputMp4Url, "https://blob.example/reel.mp4");
  });

  it("derives label from house hook phrase", () => {
    const recipe = {
      houseProject: {
        phrases: [
          {
            id: "p1",
            src: "a",
            s: 0,
            e: 1,
            text: "Thursday launch teaser",
            kind: "hook",
          },
        ],
      },
    } as EditRecipe;
    assert.equal(
      studioExportLabelPreview(recipe),
      "Thursday launch teaser",
    );
  });
});