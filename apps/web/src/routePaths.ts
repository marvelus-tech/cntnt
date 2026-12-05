/** Canonical SPA paths — keep in sync with routes.tsx */
export const ROUTE_PATHS = [
  "/",
  "/generate",
  "/studio/video",
  "/auth/callback",
] as const;

export type AppRoutePath = (typeof ROUTE_PATHS)[number];