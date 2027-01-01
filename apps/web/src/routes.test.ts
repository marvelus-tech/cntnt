import { describe, expect, it } from "vitest";
import { ROUTE_PATHS } from "./routePaths";

describe("routes", () => {
  it("documents home, generate, and auth callback paths", () => {
    expect(ROUTE_PATHS).toEqual([
      "/",
      "/generate",
      "/studio/video",
      "/runs",
      "/billing",
      "/settings",
      "/settings/billing",
      "/sign-in",
      "/work",
      "/auth/callback",
      "/privacy",
      "/terms",
      "/settings/billing",
      "/billing",
    ]);
  });
});