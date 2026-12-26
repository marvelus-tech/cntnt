import { describe, expect, it } from "vitest";
import {
  isExportDownloadReady,
  mergeMediaJobs,
  type MediaJob,
} from "./mediaJobState";

function job(partial: Partial<MediaJob> & Pick<MediaJob, "id" | "status">): MediaJob {
  return { ...partial };
}

describe("isExportDownloadReady", () => {
  it("is true for succeeded jobs with output URL", () => {
    expect(
      isExportDownloadReady(
        job({
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
        }),
      ),
    ).toBe(true);
  });

  it("is true for draft jobs that already have an output URL", () => {
    expect(
      isExportDownloadReady(
        job({
          id: "mj_1",
          status: "draft",
          outputMp4Url: "https://blob/out.mp4",
        }),
      ),
    ).toBe(true);
  });

  it("is false while render is in flight", () => {
    expect(
      isExportDownloadReady(
        job({ id: "mj_1", status: "rendering", outputMp4Url: undefined }),
      ),
    ).toBe(false);
  });

  it("is false when downloadReady is explicitly false", () => {
    expect(
      isExportDownloadReady(
        job({
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
          downloadReady: false,
        }),
      ),
    ).toBe(false);
  });
});

describe("mergeMediaJobs", () => {
  it("keeps succeeded export when a stale poll returns rendering", () => {
    const prev = job({
      id: "mj_1",
      status: "succeeded",
      outputMp4Url: "https://blob/out.mp4",
    });
    const incoming = job({
      id: "mj_1",
      status: "rendering",
    });
    const merged = mergeMediaJobs(prev, incoming);
    expect(merged.status).toBe("succeeded");
    expect(merged.outputMp4Url).toBe("https://blob/out.mp4");
  });

  it("preserves outputMp4Url when a later payload omits it", () => {
    const prev = job({
      id: "mj_1",
      status: "succeeded",
      outputMp4Url: "https://blob/out.mp4",
    });
    const incoming = job({
      id: "mj_1",
      status: "succeeded",
    });
    const merged = mergeMediaJobs(prev, incoming);
    expect(merged.outputMp4Url).toBe("https://blob/out.mp4");
  });
});