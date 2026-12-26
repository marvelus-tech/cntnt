import { describe, expect, it } from "vitest";
import { canAffordReelExport } from "./reelExportAffordance";

describe("canAffordReelExport", () => {
  it("allows export for billing admins at zero balance", () => {
    expect(canAffordReelExport(0, 1, true)).toBe(true);
  });

  it("blocks non-admins at zero balance", () => {
    expect(canAffordReelExport(0, 1, false)).toBe(false);
  });
});