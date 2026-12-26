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
  it("is true for succeeded jobs when downloadReady is set", () => {
    expect(
      isExportDownloadReady(
        job({
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
          downloadReady: true,
        }),
      ),
    ).toBe(true);
  });

  it("is false without downloadReady even when output URL exists", () => {
    expect(
      isExportDownloadReady(
        job({
          id: "mj_1",
          status: "succeeded",
          outputMp4Url: "https://blob/out.mp4",
        }),
      ),
    ).toBe(false);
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
      downloadReady: true,
    });
    const incoming = job({
      id: "mj_1",
      status: "rendering",
    });
    const merged = mergeMediaJobs(prev, incoming);
    expect(merged.status).toBe("succeeded");
    expect(merged.outputMp4Url).toBe("https://blob/out.mp4");
  });

  it("preserves downloadReady when a later payload omits it", () => {
    const prev = job({
      id: "mj_1",
      status: "succeeded",
      outputMp4Url: "https://blob/out.mp4",
      downloadReady: true,
    });
    const incoming = job({
      id: "mj_1",
      status: "succeeded",
      outputMp4Url: "https://blob/out.mp4",
    });
    const merged = mergeMediaJobs(prev, incoming);
    expect(merged.downloadReady).toBe(true);
  });

  it("preserves outputMp4Url when a later payload omits it", () => {
    const prev = job({
      id: "mj_1",
      status: "succeeded",
      outputMp4Url: "https://blob/out.mp4",
      downloadReady: true,
    });
    const incoming = job({
      id: "mj_1",
      status: "succeeded",
    });
    const merged = mergeMediaJobs(prev, incoming);
    expect(merged.outputMp4Url).toBe("https://blob/out.mp4");
  });
});