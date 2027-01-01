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
});