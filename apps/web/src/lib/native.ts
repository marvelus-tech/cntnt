import { Capacitor } from "@capacitor/core";

export type NativePlatform = "web" | "ios" | "android";

export function getNativePlatform(): NativePlatform {
  if (!Capacitor.isNativePlatform()) return "web";
  const platform = Capacitor.getPlatform();
  if (platform === "ios") return "ios";
  if (platform === "android") return "android";
  return "web";
}

export function isCapacitorNative(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * True inside the iOS/Android WebView (Capacitor bridge). In dev only, `?nativeApp=1`
 * simulates the shell for local screenshots; production web ignores that query param.
 */
export function isNativeAppShell(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (!import.meta.env.DEV || typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("nativeApp") === "1";
}

/** Page fill behind the WebView and around overscroll (matches --bg). */
export const NATIVE_SHELL_PAGE_BG = "#f2f0eb";

/**
 * Marks the document for native-only CSS (scroll containment, no rubber-band).
 * Call synchronously before the first paint when running in the app shell.
 */
export function markNativeAppShell(): void {
  if (!isNativeAppShell() || typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.classList.contains("native-app")) return;
  root.classList.add("native-app");
  root.style.backgroundColor = NATIVE_SHELL_PAGE_BG;
  document.body.style.backgroundColor = NATIVE_SHELL_PAGE_BG;
}

/** No-op on normal browsers; configures status bar, deep links, and safe defaults in the app shell. */
export async function initNativeShell(): Promise<void> {
  markNativeAppShell();
  if (!Capacitor.isNativePlatform()) return;

  const [{ App }, { StatusBar, Style }] = await Promise.all([
    import("@capacitor/app"),
    import("@capacitor/status-bar"),
  ]);

  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: "#f2f0eb" });
  } catch {
    /* Status bar plugin unavailable in some simulators */
  }

  await App.addListener("appUrlOpen", (event) => {
    const target = resolveInAppUrl(event.url);
    if (!target) return;
    window.location.assign(target);
  });
}

function resolveInAppUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.hostname !== "r33l.si" && !url.hostname.endsWith(".r33l.si")) {
      return null;
    }
    if (url.pathname.startsWith("/api/auth/callback")) {
      return `${url.pathname}${url.search}`;
    }
    if (url.pathname.startsWith("/generate")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
    if (url.pathname.startsWith("/auth/callback")) {
      return `${url.pathname}${url.search}`;
    }
    return null;
  } catch {
    return null;
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url, presentationStyle: "fullscreen" });
}

export async function hapticSuccess(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* optional */
  }
}

export async function shareOrDownloadMp4(
  jobId: string,
  blob: Blob,
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    triggerBrowserDownload(jobId, blob);
    return;
  }

  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import("@capacitor/filesystem"),
    import("@capacitor/share"),
  ]);

  const base64 = await blobToBase64(blob);
  const fileName = `r33l-${jobId}.mp4`;
  const written = await Filesystem.writeFile({
    path: fileName,
    data: base64,
    directory: Directory.Cache,
  });

  await Share.share({
    title: "R33L export",
    files: [written.uri],
    dialogTitle: "Save or share your reel",
  });
  void hapticSuccess();
}

function triggerBrowserDownload(jobId: string, blob: Blob): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `r33l-${jobId}.mp4`;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}