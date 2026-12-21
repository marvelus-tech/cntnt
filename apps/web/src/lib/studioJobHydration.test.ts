import type { EditRecipe } from "@cntnt/edit-recipe";
import { describe, expect, it } from "vitest";
import { isExportDownloadReady } from "./mediaJobState";
import {
  generateResultFromExportJob,
  shouldEnterResultsForJobId,
} from "./studioJobHydration";

describe("studioJobHydration", () => {
  it("enters results mode when jobId query is present", () => {
    expect(shouldEnterResultsForJobId("mj_abc")).toBe(true);
    expect(shouldEnterResultsForJobId(null)).toBe(false);
    expect(shouldEnterResultsForJobId("  ")).toBe(false);
  });

  it("builds GenerateResult from export job recipe for reload", () => {
    const recipe = {
      schemaVersion: "1.0.0",
      durationSec: 12,
      houseProject: { phrases: [{ id: "p1", text: "Hook", kind: "hook" }] },
    } as unknown as EditRecipe;

    const out = generateResultFromExportJob("mj_test", recipe);
    expect(out.runId).toBe("export_mj_test");
    expect(out.recipe).toBe(recipe);
    expect(out.outputs).toHaveLength(0);
  });

  it("treats succeeded job with output as download-ready after reload", () => {
    expect(
      isExportDownloadReady({
        id: "mj_08e0732a-9de",
        status: "succeeded",
        outputMp4Url: "https://blob.example/out.mp4",
      }),
    ).toBe(true);
  });
});