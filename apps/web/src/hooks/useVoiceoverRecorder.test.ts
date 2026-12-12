// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react-dom/test-utils";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatVoiceoverElapsed,
  pickVoiceoverMimeType,
  useVoiceoverRecorder,
} from "./useVoiceoverRecorder";

type HookResult = ReturnType<typeof useVoiceoverRecorder>;

function renderHook(): { api: HookResult; unmount: () => void; rerender: () => void } {
  const ref: { current: HookResult | null } = { current: null };

  function Harness() {
    ref.current = useVoiceoverRecorder();
    return null;
  }

  const container = document.createElement("div");
  let root: Root | null = createRoot(container);

  act(() => {
    root!.render(createElement(Harness));
  });

  return {
    get api() {
      if (!ref.current) throw new Error("hook not ready");
      return ref.current;
    },
    rerender() {
      act(() => {
        root!.render(createElement(Harness));
      });
    },
    unmount() {
      act(() => {
        root?.unmount();
        root = null;
      });
    },
  };
}

class MockMediaRecorder {
  static isTypeSupported = vi.fn((mime: string) => mime.startsWith("audio/webm"));
  state: RecordingState = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((e: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(
    public _stream: MediaStream,
    public _options?: MediaRecorderOptions,
  ) {
    if (_options?.mimeType) this.mimeType = _options.mimeType;
  }

  start() {
    this.state = "recording";
  }

  stop() {
    this.state = "inactive";
    const blob = new Blob(["audio-bytes"], { type: this.mimeType });
    this.ondataavailable?.({ data: blob } as BlobEvent);
    this.onstop?.();
  }
}

describe("voiceover recorder helpers", () => {
  it("formats elapsed mm:ss", () => {
    expect(formatVoiceoverElapsed(0)).toBe("0:00");
    expect(formatVoiceoverElapsed(65_000)).toBe("1:05");
  });

  it("picks a supported mime type", () => {
    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    expect(pickVoiceoverMimeType()).toBe("audio/webm;codecs=opus");
    vi.unstubAllGlobals();
  });
});

describe("useVoiceoverRecorder", () => {
  const trackStop = vi.fn();

  beforeEach(() => {
    trackStop.mockClear();
    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
    vi.stubGlobal("navigator", {
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: trackStop }],
        }),
      },
    });
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:preview");
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("moves idle → recording → review on a successful take", async () => {
    const hook = renderHook();

    expect(hook.api.phase).toBe("idle");

    await act(async () => {
      await hook.api.startRecording();
    });

    expect(hook.api.phase).toBe("recording");

    act(() => {
      hook.api.stopRecording();
    });

    expect(hook.api.phase).toBe("review");
    expect(hook.api.recordedFile).not.toBeNull();
    expect(hook.api.recordedFile?.name).toMatch(/^voiceover-\d+\.webm$/);
    expect(hook.api.previewUrl).toBe("blob:preview");

    hook.unmount();
    expect(trackStop).toHaveBeenCalled();
  });

  it("enters denied when permission is blocked", async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });

    const hook = renderHook();

    await act(async () => {
      await hook.api.startRecording();
    });

    expect(hook.api.phase).toBe("denied");
    expect(hook.api.errorMessage).toMatch(/blocked/i);

    hook.unmount();
  });

  it("reports unsupported when MediaRecorder is missing", async () => {
    // @ts-expect-error deliberate removal for test
    delete globalThis.MediaRecorder;

    const hook = renderHook();

    expect(hook.api.isSupported).toBe(false);

    await act(async () => {
      await hook.api.startRecording();
    });

    expect(hook.api.phase).toBe("unsupported");

    hook.unmount();
  });

  it("discards review and returns to idle", async () => {
    const hook = renderHook();

    await act(async () => {
      await hook.api.startRecording();
    });
    act(() => hook.api.stopRecording());
    expect(hook.api.phase).toBe("review");

    act(() => hook.api.discardTake());
    expect(hook.api.phase).toBe("idle");
    expect(hook.api.recordedFile).toBeNull();

    hook.unmount();
  });
});