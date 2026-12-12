/**
 * Pre-bundle Vercel API route handlers to CJS so lambdas ship workspace code
 * without relying on NFT symlinks. Runs only in Vercel build (see vercel.json).
 *
 * Each handler .ts is compiled to .js and the source is renamed to .ts.off so
 * @vercel/build only registers the bundled .js entry.
 */
import * as esbuild from "esbuild";
import { existsSync, renameSync } from "node:fs";
import { globSync } from "glob";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

if (process.env.VERCEL !== "1") {
  console.log("bundle-vercel-api: skip (VERCEL!=1)");
  process.exit(0);
}

const EXTERNAL = [
  "@vercel/blob",
  "@vercel/postgres",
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
];

const handlerFiles = globSync("api/**/*.ts", {
  cwd: root,
  ignore: ["api/_lib/**", "**/*.test.ts"],
});

if (handlerFiles.length === 0) {
  throw new Error("bundle-vercel-api: no handler entrypoints found");
}

for (const rel of handlerFiles) {
  const absTs = join(root, rel);
  const absJs = absTs.replace(/\.ts$/, ".js");
  const offTs = `${absTs}.off`;

  await esbuild.build({
    absWorkingDir: root,
    entryPoints: [rel],
    outfile: absJs,
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    logLevel: "warning",
    packages: "bundle",
    external: EXTERNAL,
    sourcemap: false,
  });

  if (existsSync(offTs)) {
    throw new Error(`Refusing to overwrite leftover ${offTs}`);
  }
  renameSync(absTs, offTs);
  console.log(`Bundled API handler: ${rel} -> ${rel.replace(/\.ts$/, ".js")}`);
}

console.log(`bundle-vercel-api: ${handlerFiles.length} handlers`);