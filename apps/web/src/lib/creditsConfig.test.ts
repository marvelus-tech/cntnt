import { describe, expect, it } from "vitest";
import {
  CREDITS_PER_STUDIO_GENERATE,
  creditBalanceState,
} from "./creditsConfig";

describe("creditBalanceState", () => {
  it("marks empty at zero or below", () => {
    expect(creditBalanceState(0)).toBe("empty");
    expect(creditBalanceState(-1)).toBe("empty");
  });

  it("marks low above zero but below one generate", () => {
    expect(creditBalanceState(1)).toBe("low");
    expect(creditBalanceState(CREDITS_PER_STUDIO_GENERATE - 1)).toBe("low");
  });

  it("marks ok at generate cost or more", () => {
    expect(creditBalanceState(CREDITS_PER_STUDIO_GENERATE)).toBe("ok");
    expect(creditBalanceState(100)).toBe("ok");
  });
});