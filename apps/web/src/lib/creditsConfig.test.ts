import { describe, expect, it } from "vitest";
import {
  CREDITS_PER_STUDIO_GENERATE,
  EXPORT_MAX_SECONDS,
  exportButtonCostLabel,
  formatExportMp4ButtonLabel,
  reelBalanceState,
  reelShortfallMessage,
  reelsRequiredForDuration,
} from "./creditsConfig";

describe("reelBalanceState", () => {
  it("marks empty at zero or below", () => {
    expect(reelBalanceState(0)).toBe("empty");
    expect(reelBalanceState(-1)).toBe("empty");
  });

  it("marks ok at one reel or more", () => {
    expect(reelBalanceState(1)).toBe("ok");
    expect(reelBalanceState(4)).toBe("ok");
  });
});

describe("reelsRequiredForDuration", () => {
  it("uses 1 and 2 reel bands through 60s", () => {
    expect(reelsRequiredForDuration(20)).toBe(1);
    expect(reelsRequiredForDuration(30)).toBe(1);
    expect(reelsRequiredForDuration(45)).toBe(2);
    expect(EXPORT_MAX_SECONDS).toBe(60);
  });
});

describe("export button labels", () => {
  it("shows free trial when available on short reels", () => {
    const cost = exportButtonCostLabel({
      durationSec: 25,
      freeWatermarkedTrialAvailable: true,
    });
    expect(formatExportMp4ButtonLabel(cost)).toBe("Export MP4 · Free trial");
  });

  it("shows reel count when trial is used", () => {
    const cost = exportButtonCostLabel({
      durationSec: 25,
      freeWatermarkedTrialAvailable: false,
    });
    expect(formatExportMp4ButtonLabel(cost)).toBe("Export MP4 · 1 reel");
  });

  it("matches studio generate threshold for low balance copy", () => {
    expect(CREDITS_PER_STUDIO_GENERATE).toBe(12);
    expect(reelShortfallMessage(0, 2)).toBe(
      "You have 0 reels; this export needs 2 reels.",
    );
  });
});