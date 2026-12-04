#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const fixtureArg = process.argv[2];
if (!fixtureArg) {
  console.error(
    "Usage: npm run preview:recipe -- packages/edit-recipe/fixtures/karen-style.json",
  );
  process.exit(1);
}

const path = resolve(process.cwd(), fixtureArg);
const raw = JSON.parse(readFileSync(path, "utf8"));
const id = raw.id ?? "preview";
process.env.VITE_RECIPE_FIXTURE = path;
process.env.VITE_RECIPE_ID = id;

console.log(`Validated fixture: ${path}`);
console.log("Starting web dev server. Open /studio/video after boot.\n");

const child = spawn(
  "npm",
  ["run", "dev", "-w", "@cntnt/web"],
  { stdio: "inherit", env: process.env, shell: true },
);
child.on("exit", (code) => process.exit(code ?? 0));