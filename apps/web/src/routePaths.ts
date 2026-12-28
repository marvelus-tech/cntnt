/** Canonical SPA paths — keep in sync with routes.tsx */
export const ROUTE_PATHS = [
  "/",
  "/generate",
  "/studio/video",
  "/runs",
  "/billing",
  "/settings",
  "/settings/billing",
  "/sign-in",
  "/work",
  "/auth/callback",
  "/privacy",
  "/terms",
  "/settings/billing",
  "/billing",
] as const;

export type AppRoutePath = (typeof ROUTE_PATHS)[number];