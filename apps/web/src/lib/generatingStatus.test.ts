import { describe, expect, it } from "vitest";
import { resolveGeneratingStatus } from "./generatingStatus";

describe("resolveGeneratingStatus", () => {
  it("does not show exporting overlay when exporting flag is false after terminal job", () => {
    const out = resolveGeneratingStatus({
      busy: false,
      regenerating: false,
      preparingReel: false,
      exporting: false,
      reelPrepareProgress: null,
      exportStatusLabel: "Export complete",
    });
    expect(out.active).toBe(false);
  });

  it("shows export status while exporting", () => {
    const out = resolveGeneratingStatus({
      busy: false,
      regenerating: false,
      preparingReel: false,
      exporting: true,
      reelPrepareProgress: null,
      exportStatusLabel: "Creating your video · 12s",
    });
    expect(out.active).toBe(true);
    expect(out.statusLine).toContain("Creating your video");
  });
});