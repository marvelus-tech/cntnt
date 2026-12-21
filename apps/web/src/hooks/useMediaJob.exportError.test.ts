import { describe, expect, it } from "vitest";
import { exportFailureMessage, type MediaJob } from "./useMediaJob";

describe("exportFailureMessage", () => {
  it("reads failed job error and top-level error", () => {
    const job: MediaJob = {
      id: "mj_1",
      status: "failed",
      error: "Modal render HTTP 503: size",
    };
    expect(
      exportFailureMessage({
        job,
        error: "Modal render HTTP 503",
      }),
    ).toBe("Modal render HTTP 503");
  });

  it("returns null for in-progress job", () => {
    expect(
      exportFailureMessage({
        job: { id: "mj_2", status: "rendering" },
      }),
    ).toBeNull();
  });
});