import { describe, expect, it, vi } from "vitest";
import { parseEditRecipe } from "@cntnt/edit-recipe";
import { resolveStudioPreviewPlaybackUrl } from "./studioPreviewPlayback";

vi.mock("./studioPreviewVideoProbe", () => ({
  probeStudioPreviewVideoUrl: vi.fn(async (url: string) => url.includes(".mp4")),
}));

describe("resolveStudioPreviewPlaybackUrl", () => {
  it("requests preview-proxy before accepting raw blob after Make reel prepare", async () => {
    const recipe = parseEditRecipe({
      schemaVersion: "1.0.0",
      title: "t",
      exportPreset: "instagram_reel_1080x1920",
      fps: 30,
      durationSec: 12,
      width: 1080,
      height: 1920,
      houseSourceUrls: {
        "voice/voice_0_iphone.mov":
          "https://blob.example/studio/iphone.mov",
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
      houseProject: {
        schemaVersion: "1.0.0",
        brand: {
          name: "A",
          handle: "@a",
          textColor: "#EFEAD8",
          accent: "#C8F55A",
          ink: "#10110E",
          fontMain: "Inter Black",
          fontContrast: "Instrument Serif Italic",
        },
        sources: {
          voice: [{ id: "main", file: "voice/voice_0_iphone.mov" }],
          clips: [],
          stills: [],
        },
        phrases: [
          {
            id: "p1",
            src: "main",
            s: 0,
            e: 1,
            gapAfter: 0,
            text: "one",
            kind: "hook",
            approved: false,
          },
        ],
        shots: [],
        captions: [],
        cutListApproved: false,
      },
    });

    const fetchPreviewProxy = vi.fn(async () => "https://blob.example/proxy.mp4");

    const url = await resolveStudioPreviewPlaybackUrl({
      candidateUrl: "blob:raw-mov",
      httpsSource: "https://blob.example/studio/iphone.mov",
      objectUrl: "blob:raw-mov",
      recipe,
      fetchPreviewProxy,
    });

    expect(fetchPreviewProxy).toHaveBeenCalledOnce();
    expect(url).toBe("https://blob.example/proxy.mp4");
  });

  it("uses preview-proxy MP4 even when raw .mov probe would fail in Chrome", async () => {
    const { probeStudioPreviewVideoUrl } = await import(
      "./studioPreviewVideoProbe"
    );
    vi.mocked(probeStudioPreviewVideoUrl).mockResolvedValue(false);

    const fetchPreviewProxy = vi.fn(async () => "https://blob.example/proxy.mp4");

    const url = await resolveStudioPreviewPlaybackUrl({
      candidateUrl: "https://blob.example/studio/iphone.mov",
      httpsSource: "https://blob.example/studio/iphone.mov",
      recipe: undefined,
      fetchPreviewProxy,
    });

    expect(url).toBe("https://blob.example/proxy.mp4");
    expect(probeStudioPreviewVideoUrl).not.toHaveBeenCalledWith(
      "https://blob.example/studio/iphone.mov",
      expect.anything(),
    );
  });
});