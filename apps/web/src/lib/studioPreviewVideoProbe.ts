import { videoFrameHasVisiblePixels } from "./mediaThumbnailVideo";

async function seekVideoToSample(video: HTMLVideoElement): Promise<void> {
  const t =
    Number.isFinite(video.duration) && video.duration > 0 ?
      Math.min(0.12, video.duration / 8)
    : 0.05;
  video.currentTime = t;
  await new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      resolve();
    };
    const onError = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      reject(new Error("video seek failed"));
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

/** Returns true when the browser can decode non-blank pixels from this URL. */
export async function probeStudioPreviewVideoUrl(
  url: string,
  options: { crossOrigin?: "anonymous" } = {},
): Promise<boolean> {
  if (!url) return false;

  return await new Promise<boolean>((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    if (options.crossOrigin) {
      video.crossOrigin = options.crossOrigin;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(failSafe);
      video.src = "";
      resolve(ok);
    };

    const failSafe = window.setTimeout(() => finish(false), 8_000);

    video.addEventListener("error", () => finish(false));
    video.addEventListener("loadeddata", () => {
      void (async () => {
        try {
          if (video.videoWidth === 0 || video.videoHeight === 0) {
            finish(false);
            return;
          }
          await seekVideoToSample(video);
          finish(videoFrameHasVisiblePixels(video));
        } catch {
          finish(false);
        }
      })();
    });

    video.src = url;
  });
}