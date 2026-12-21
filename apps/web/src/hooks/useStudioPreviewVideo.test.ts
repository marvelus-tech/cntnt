// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react-dom/test-utils";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { parseEditRecipe } from "@cntnt/edit-recipe";

vi.mock("../lib/api/previewProxyClient", () => ({
  fetchStudioPreviewProxy: vi.fn(),
}));

vi.mock("../lib/studioPreviewVideoProbe", () => ({
  probeStudioPreviewVideoUrl: vi.fn(),
}));

import { fetchStudioPreviewProxy } from "../lib/api/previewProxyClient";
import { probeStudioPreviewVideoUrl } from "../lib/studioPreviewVideoProbe";
import { useStudioPreviewVideo } from "./useStudioPreviewVideo";

const fetchProxy = vi.mocked(fetchStudioPreviewProxy);
const probe = vi.mocked(probeStudioPreviewVideoUrl);

describe("useStudioPreviewVideo", () => {
  it("uses preview-proxy H.264 URL instead of raw .mov when proxy succeeds", async () => {
    fetchProxy.mockResolvedValue("https://blob.example/proxy.mp4");
    probe.mockResolvedValue(false);

    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 8,
      width: 1080,
      height: 1920,
      videoSource: {
        url: "https://blob.example/clip.mov",
        inPointSec: 0,
      },
      textLayers: [
        {
          id: "a",
          composition: "BottomCaption",
          zIndex: 1,
          startSec: 0,
          endSec: 2,
          behindSubject: false,
          props: { text: "x" },
        },
      ],
      audio: { preset: "reel_hook_v1" },
    });

    const ref: { current: ReturnType<typeof useStudioPreviewVideo> | null } = {
      current: null,
    };

    function Harness() {
      ref.current = useStudioPreviewVideo({ recipe, mediaFiles: [] });
      return null;
    }

    const container = document.createElement("div");
    const root: Root = createRoot(container);

    await act(async () => {
      root.render(createElement(Harness));
    });

    await vi.waitFor(() => {
      expect(ref.current?.previewVideoUrl).toBe("https://blob.example/proxy.mp4");
    });

    expect(fetchProxy).toHaveBeenCalledWith(
      expect.objectContaining({
        inputUrl: "https://blob.example/clip.mov",
      }),
    );

    await act(async () => {
      root.unmount();
    });
  });
});