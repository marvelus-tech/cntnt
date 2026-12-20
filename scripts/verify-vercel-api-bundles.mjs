/**
 * CI: bundle every Vercel API handler like production (CJS) and require() each
 * bundle to catch cold-start throws (e.g. import.meta.url in CJS).
 */
import * as esbuild from "esbuild";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { globSync } from "glob";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Resolve externals (@vercel/blob, etc.) from the repo root, not the temp bundle dir. */
const requireBundle = createRequire(join(root, "package.json"));

/** Keep in sync with scripts/bundle-vercel-api.mjs */
export const API_BUNDLE_EXTERNAL = [
  "@vercel/blob",
  "@vercel/blob/client",
  "@neondatabase/serverless",
  "buffer",
  "crypto",
  "fs",
  "path",
  "node:buffer",
  "node:crypto",
  "node:fs",
  "node:path",
  "node:stream",
  "node:url",
  "node:util",
  "raw-body",
];

export function listApiHandlerEntrypoints() {
  return globSync("api/**/*.ts", {
    cwd: root,
    ignore: ["api/_lib/**", "**/*.test.ts"],
  });
}

/**
 * @param {{ outDir?: string; handlerFilter?: (rel: string) => boolean }} [options]
 */
export async function verifyVercelApiBundlesLoad(options = {}) {
  const handlers = listApiHandlerEntrypoints().filter(
    options.handlerFilter ?? (() => true),
  );
  if (handlers.length === 0) {
    throw new Error("verify-vercel-api-bundles: no handler entrypoints found");
  }

  /** Under repo root so nested require() resolves hoisted node_modules. */
  const outDir =
    options.outDir ?? join(root, ".cache", "vercel-api-bundle-verify");
  const createdOutDir = !options.outDir;
  mkdirSync(outDir, { recursive: true });

  const failures = [];

  try {
    for (const rel of handlers) {
      const base = rel.replace(/^api\//, "").replace(/\.ts$/, "");
      const outFile = join(outDir, `${base.replace(/\//g, "__")}.bundle.cjs`);
      const source = readFileSync(join(root, rel), "utf8");
      if (source.includes("bundle-vercel-api.mjs")) {
        continue;
      }

      await esbuild.build({
        absWorkingDir: root,
        entryPoints: [rel],
        outfile: outFile,
        bundle: true,
        platform: "node",
        format: "cjs",
        target: "node22",
        logLevel: "silent",
        packages: "bundle",
        external: API_BUNDLE_EXTERNAL,
        sourcemap: false,
      });

      try {
        const loaded = requireBundle(outFile);
        const defaultExport = loaded.default ?? loaded;
        const hasHandler =
          typeof defaultExport === "function" ||
          typeof defaultExport?.fetch === "function" ||
          typeof loaded.fetch === "function";
        if (!hasHandler) {
          failures.push({
            handler: rel,
            error: "bundle loaded but no default/handler export",
          });
        }
      } catch (err) {
        failures.push({
          handler: rel,
          error: err instanceof Error ? err.stack ?? err.message : String(err),
        });
      }
    }
  } finally {
    if (createdOutDir) {
      rmSync(outDir, { recursive: true, force: true });
    }
  }

  if (failures.length > 0) {
    const detail = failures
      .map((f) => `${f.handler}:\n${f.error}`)
      .join("\n\n");
    throw new Error(
      `verify-vercel-api-bundles: ${failures.length} handler(s) failed to load:\n${detail}`,
    );
  }

  return { handlersChecked: handlers.length };
}

const isCli =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCli) {
  verifyVercelApiBundlesLoad()
    .then(({ handlersChecked }) => {
      console.log(
        `verify-vercel-api-bundles: OK (${handlersChecked} handlers)`,
      );
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}