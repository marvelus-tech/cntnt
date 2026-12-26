import { describe, expect, it } from "vitest";
import type { StudioDraftMeta } from "./studioDraft";
import { isStudioDraftRestorable } from "./studioDraftRestorable";

function meta(partial: Partial<StudioDraftMeta> = {}): StudioDraftMeta {
  return {
    brief: "",
    stylePackId: "",
    fileNames: [],
    notPersistedFileNames: [],
    savedAt: new Date().toISOString(),
    result: null,
    previewBlobUrlsByFileName: {},
    jobId: undefined,
    studioPhase: undefined,
    ...partial,
  };
}

describe("isStudioDraftRestorable", () => {
  it("is false for large media-only drafts without a prepared recipe", () => {
    expect(
      isStudioDraftRestorable(
        meta({
          fileNames: ["clip1.mov"],
          notPersistedFileNames: ["clip1.mov"],
        }),
        [],
      ),
    ).toBe(false);
  });

  it("is true when a prepared recipe was saved", () => {
    expect(
      isStudioDraftRestorable(
        meta({
          result: {
            runId: "r1",
            model: "house-prepare",
            outputs: [],
            retrievalIds: [],
            stub: false,
            recipe: { houseProject: {} } as never,
          },
        }),
        [],
      ),
    ).toBe(true);
  });
});