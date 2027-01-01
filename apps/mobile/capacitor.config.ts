import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "si.r33l.app",
  appName: "R33L",
  webDir: "www",
  /** Behind-WebView fill when content does not cover the viewport. */
  backgroundColor: "#F2F0EB",
  server: {
    url: "https://r33l.si",
    cleartext: false,
    allowNavigation: ["r33l.si", "*.r33l.si"],
  },
  android: {
    backgroundColor: "#F2F0EB",
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: "#F2F0EB",
    contentInset: "automatic",
    /**
     * Let the SPA scroll inside data-native-scroll-root; disables WKWebView rubber-band.
     */
    scrollEnabled: false,
  },
};

export default config;