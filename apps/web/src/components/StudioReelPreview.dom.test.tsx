// @vitest-environment jsdom
import type { EditRecipe } from "@cntnt/edit-recipe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioReelPreview } from "./StudioReelPreview";

vi.mock("../hooks/useStudioPreviewVideo", () => ({
  useStudioPreviewVideo: vi.fn(() => ({
    previewVideoUrl: "blob:fixture-preview",
  })),
}));

vi.mock("@remotion/player", () => ({
  Player: () => createElement("div", { "data-testid": "remotion-player" }),
}));

const recipe = {
  schemaVersion: "1.0.0",
  id: "test-reel",
  title: "Test",
  exportPreset: "instagram_reel_1080x1920",
  fps: 30,
  durationSec: 7,
  width: 1080,
  height: 1920,
  visual: {
    stylePack: "bold_clean",
    colorGrade: "natural",
    accentColor: "lime",
  },
  houseProject: { id: "hp-1", clips: [], captions: [] },
} as unknown as EditRecipe;

describe("StudioReelPreview export preview", () => {
  let root: Root;
  let container: HTMLDivElement;
  let originalCreateElement: typeof document.createElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName, options) => {
      const el = originalCreateElement(tagName, options);
      if (tagName.toLowerCase() === "video") {
        queueMicrotask(() => {
          el.dispatchEvent(new Event("loadeddata"));
        });
      }
      return el;
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("does not render style specimen labels when preview footage is active", async () => {
    await act(async () => {
      root.render(
        createElement(StudioReelPreview, {
          recipe,
          mediaFiles: [],
          preparingReel: false,
          suppressPrepareOverlay: true,
          reelReady: true,
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="remotion-player"]')).not.toBeNull();
    expect(container.textContent).not.toMatch(/\bHOOK\b/);
    expect(container.textContent).not.toMatch(/\bBOLD\b/);
    expect(container.textContent).not.toMatch(/\bclean\b/i);
  });
});