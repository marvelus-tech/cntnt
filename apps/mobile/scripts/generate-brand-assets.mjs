/**
 * @deprecated use repo root: npm run icons:generate
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const result = spawnSync("node", ["scripts/generate-r33l-icons.mjs"], {
  cwd: repoRoot,
  stdio: "inherit",
});
process.exit(result.status ?? 1);