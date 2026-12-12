import { describe, expect, it } from "vitest";
import {
  posterStyleFromRunId,
  runCardBlurb,
  runCardTitle,
} from "./runPoster";

describe("runPoster", () => {
  it("is stable per run id", () => {
    const a = posterStyleFromRunId("run-abc");
    const b = posterStyleFromRunId("run-abc");
    expect(a.background).toBe(b.background);
  });

  it("truncates long titles", () => {
    const long = "x".repeat(80);
    expect(runCardTitle(long).endsWith("…")).toBe(true);
  });

  it("falls back blurb when caption empty", () => {
    expect(runCardBlurb("")).toMatch(/keep editing with AI/i);
  });
});