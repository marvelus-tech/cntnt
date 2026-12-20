// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MediaThumbnail } from "./StudioComposerCard";

describe("MediaThumbnail MOV fallback", () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.spyOn(HTMLVideoElement.prototype, "canPlayType").mockReturnValue("maybe");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(() => "blob:mock-video"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("keeps the Video tile when videoWidth stays 0 through decode events", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "clip.mov", {
      type: "video/quicktime",
    });

    await act(async () => {
      root.render(createElement(MediaThumbnail, { file }));
      await Promise.resolve();
    });

    const video = container.querySelector("video");
    expect(video).toBeTruthy();

    Object.defineProperty(video!, "videoWidth", {
      value: 0,
      configurable: true,
    });
    Object.defineProperty(video!, "videoHeight", {
      value: 0,
      configurable: true,
    });
    Object.defineProperty(video!, "duration", {
      value: 10,
      configurable: true,
    });

    await act(async () => {
      video!.dispatchEvent(new Event("loadedmetadata"));
      video!.dispatchEvent(new Event("seeked"));
      video!.dispatchEvent(new Event("loadeddata"));
    });

    expect(container.textContent).toContain("Video");
    expect(container.querySelector("video")).toBeNull();
  });
});