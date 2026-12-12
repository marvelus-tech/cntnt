import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@cntnt/pipeline": path.resolve(
        __dirname,
        "../../packages/pipeline/src/client.ts",
      ),
      "@cntnt/edit-recipe": path.resolve(
        __dirname,
        "../../packages/edit-recipe/src/index.ts",
      ),
      "@cntnt/remotion-templates": path.resolve(
        __dirname,
        "../../packages/remotion-templates/src/index.ts",
      ),
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
});