import { describe, expect, it } from "vitest";
import { safeReturnPath, signInHref } from "./safeReturnPath";

describe("safeReturnPath", () => {
  it("accepts safe relative paths", () => {
    expect(safeReturnPath("/settings/billing")).toBe("/settings/billing");
    expect(safeReturnPath("/generate?step=2")).toBe("/generate?step=2");
  });

  it("rejects open redirects", () => {
    expect(safeReturnPath("//evil.test/phish")).toBeNull();
    expect(safeReturnPath("https://evil.test")).toBeNull();
    expect(safeReturnPath("generate")).toBeNull();
  });
});

describe("signInHref", () => {
  it("embeds next when path is safe", () => {
    expect(signInHref("/settings/billing")).toBe(
      "/sign-in?next=%2Fsettings%2Fbilling",
    );
  });

  it("falls back without next", () => {
    expect(signInHref("//nope")).toBe("/sign-in");
  });
});