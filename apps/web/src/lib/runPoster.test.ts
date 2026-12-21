import { describe, expect, it } from "vitest";
import { exportReadyPosterStyle, posterStyleFromRunId } from "./runPoster";

describe("exportReadyPosterStyle", () => {
  it("uses stable success green regardless of run id", () => {
    const ready = exportReadyPosterStyle();
    expect(ready.background).toBe("#16a34a");
    expect(posterStyleFromRunId("export_mj_red").background).not.toBe(
      ready.background,
    );
  });
});