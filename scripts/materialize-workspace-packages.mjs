/**
 * Replace npm workspace symlinks with real copies so Vercel function tracing
 * ships @cntnt/* package dist (and package.json) inside lambdas.
 */
import { cpSync, existsSync, lstatSync, rmSync } from "node:fs";
import { join } from "node:path";

const PACKAGES = ["edit-recipe", "pipeline", "render-core"];

const hasBuiltDist = PACKAGES.every((name) =>
  existsSync(join("packages", name, "dist", "index.js")),
);
if (!hasBuiltDist) {
  console.log(
    "Skip materialize: workspace dist not built yet (postinstall before build is OK)",
  );
  process.exit(0);
}

for (const name of PACKAGES) {
  const src = join("packages", name);
  const dest = join("node_modules", "@cntnt", name);
  if (!existsSync(src)) {
    throw new Error(`Missing workspace package source: ${src}`);
  }
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  cpSync(src, dest, { recursive: true });
  if (!lstatSync(dest).isDirectory()) {
    throw new Error(`Failed to materialize ${dest}`);
  }
}

console.log(
  `Materialized workspace packages: ${PACKAGES.map((p) => `@cntnt/${p}`).join(", ")}`,
);