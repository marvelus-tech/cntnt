// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ReelExportCard } from "./ReelExportCard";

const blockedMessage =
  "Could not transcribe your voice. Try re-recording or upload again.";

const noopExport = {
  job: null,
  exportError: null,
  exporting: false,
  startExport: vi.fn(async () => {}),
  resetExport: vi.fn(),
};

describe("ReelExportCard analyzeBlocked UX", () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("shows server error in Export card when analyze is blocked without a recipe", async () => {
    await act(async () => {
      root.render(
        createElement(ReelExportCard, {
          locked: false,
          canAnalyzeReel: true,
          reelAnalyzeBlocked: true,
          reelAnalyzeBlockedMessage: blockedMessage,
          onAnalyzeReel: vi.fn(),
          showInlinePreview: false,
          ...noopExport,
        }),
      );
      await Promise.resolve();
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(blockedMessage);
    expect(container.textContent).toContain("Try again");
    expect(container.textContent).not.toMatch(/appears here after analysis/i);
  });
});