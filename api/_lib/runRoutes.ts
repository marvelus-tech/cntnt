import type { VercelRequest } from "@vercel/node";

const RUNS_API_PREFIX = "/api/runs";

/**
 * Bare `/api/runs` does not match `api/runs/[[...path]]` on Vercel (optional catch-all
 * needs ≥1 segment). vercel.json rewrites the list URL to this sentinel segment.
 */
export const RUNS_LIST_PATH_SEGMENT = "_index";

export function isRunsListSegments(segments: string[]): boolean {
  return (
    segments.length === 0 || segments[0] === RUNS_LIST_PATH_SEGMENT
  );
}

export function runsPathSegmentsFromUrl(url: string): string[] {
  try {
    const pathname = new URL(url, "http://n").pathname.replace(/\/+$/, "");
    if (pathname === RUNS_API_PREFIX) return [];
    if (!pathname.startsWith(`${RUNS_API_PREFIX}/`)) return [];
    return pathname
      .slice(RUNS_API_PREFIX.length + 1)
      .split("/")
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function runsPathSegments(
  query: VercelRequest["query"],
  requestUrl?: string,
): string[] {
  const raw = query.path;
  let fromQuery: string[] = [];
  if (raw != null) {
    if (typeof raw === "string") fromQuery = raw ? [raw] : [];
    else fromQuery = raw.filter(Boolean);
  }
  if (fromQuery.length > 0) return fromQuery;
  if (requestUrl) return runsPathSegmentsFromUrl(requestUrl);
  return [];
}

export function runIdFromSegments(segments: string[]): string | undefined {
  return segments[0];
}