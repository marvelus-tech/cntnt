import type { EditRecipe } from "@cntnt/edit-recipe";
import { describe, expect, it } from "vitest";
import { isExportDownloadReady } from "./mediaJobState";
import {
  generateResultFromExportJob,
  isExportJobRestoreActive,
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

  it("keeps restore active until recipe is in UI or export is ready", () => {
    expect(
      isExportJobRestoreActive("mj_1", {
        resumePending: true,
        job: null,
        loadError: null,
        hasRecipeInUi: false,
      }),
    ).toBe(true);
    expect(
      isExportJobRestoreActive("mj_1", {
        resumePending: false,
        job: {
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
          downloadReady: true,
        },
        loadError: null,
        hasRecipeInUi: false,
      }),
    ).toBe(false);
    expect(
      isExportJobRestoreActive("mj_1", {
        resumePending: false,
        job: null,
        loadError: null,
        hasRecipeInUi: false,
      }),
    ).toBe(true);
  });

  it("ends restore when succeeded job has output without downloadReady yet", () => {
    expect(
      isExportJobRestoreActive("mj_1", {
        resumePending: false,
        job: {
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
        },
        loadError: null,
        hasRecipeInUi: false,
      }),
    ).toBe(false);
  });

  it("treats succeeded job with output as download-ready after reload", () => {
    expect(
      isExportDownloadReady({
        id: "mj_08e0732a-9de",
        status: "succeeded",
        outputMp4Url: "https://blob.example/out.mp4",
        downloadReady: true,
      }),
    ).toBe(true);
  });
});