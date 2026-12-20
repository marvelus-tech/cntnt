import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * ESM module directory. Undefined in Vercel CJS API bundles where `import.meta.url`
 * is missing and `fileURLToPath` would throw ERR_INVALID_ARG_TYPE at cold start.
 */
export function moduleDirname(): string | undefined {
  try {
    const meta = import.meta.url;
    if (typeof meta === "string" && meta.length > 0) {
      return dirname(fileURLToPath(meta));
    }
  } catch {
    /* bundled CJS handler */
  }
  return undefined;
}