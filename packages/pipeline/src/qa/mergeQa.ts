import type { QaGates } from "@cntnt/edit-recipe";

export function mergeQaResults(
  parts: Array<{
    pass: boolean;
    failures: string[];
    checks?: Record<string, boolean>;
  }>,
): QaGates {
  const failures: string[] = [];
  const checks: Record<string, boolean> = {};
  let pass = true;
  for (const p of parts) {
    if (!p.pass) pass = false;
    failures.push(...p.failures);
    if (p.checks) {
      for (const [k, v] of Object.entries(p.checks)) {
        checks[k] = v;
      }
    }
  }
  return {
    pass: pass && parts.every((p) => p.pass),
    failures: [...new Set(failures)],
    checks: Object.keys(checks).length ? checks : undefined,
  };
}