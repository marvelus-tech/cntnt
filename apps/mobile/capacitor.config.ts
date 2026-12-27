import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "si.r33l.app",
  appName: "R33L",
  webDir: "www",
  server: {
    url: "https://r33l.si",
    cleartext: false,
    allowNavigation: ["r33l.si", "*.r33l.si"],
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "automatic",
    scrollEnabled: true,
  },
};

export default config;