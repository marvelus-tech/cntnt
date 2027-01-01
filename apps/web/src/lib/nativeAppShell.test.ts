import { afterEach, describe, expect, it, vi } from "vitest";

const capacitorState = vi.hoisted(() => ({
  isNative: false,
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => capacitorState.isNative,
    getPlatform: () => (capacitorState.isNative ? "ios" : "web"),
  },
}));

describe("isNativeAppShell", () => {
  afterEach(() => {
    capacitorState.isNative = false;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is true when Capacitor reports a native platform", async () => {
    capacitorState.isNative = true;
    const { isNativeAppShell } = await import("./native");
    expect(isNativeAppShell()).toBe(true);
  });

  it("is false on web without dev override", async () => {
    vi.stubEnv("DEV", false);
    capacitorState.isNative = false;
    const { isNativeAppShell } = await import("./native");
    expect(isNativeAppShell()).toBe(false);
  });

  it("honors nativeApp=1 in dev for screenshots", async () => {
    vi.stubEnv("DEV", true);
    capacitorState.isNative = false;
    vi.stubGlobal("window", {
      location: { search: "?nativeApp=1" },
    });
    const { isNativeAppShell } = await import("./native");
    expect(isNativeAppShell()).toBe(true);
  });

  it("markNativeAppShell adds native-app class and page background", async () => {
    vi.stubEnv("DEV", true);
    capacitorState.isNative = false;
    const doc = {
      documentElement: {
        classList: { contains: () => false, add: vi.fn() },
        style: { backgroundColor: "" },
      },
      body: { style: { backgroundColor: "" } },
    };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", {
      location: { search: "?nativeApp=1" },
    });
    const { markNativeAppShell, NATIVE_SHELL_PAGE_BG } = await import("./native");
    markNativeAppShell();
    expect(doc.documentElement.classList.add).toHaveBeenCalledWith("native-app");
    expect(doc.documentElement.style.backgroundColor).toBe(NATIVE_SHELL_PAGE_BG);
    expect(doc.body.style.backgroundColor).toBe(NATIVE_SHELL_PAGE_BG);
  });
});