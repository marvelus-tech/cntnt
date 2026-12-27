/** Strip infra and operator hints before showing errors in the web app. */

const INFRA_PATTERN =
  /modal|MODAL_|BLOB_READ_WRITE|console\.x\.ai|localhost|POSTGRES_URL|AUTH_EMAIL|neon\.|soshl_|cntnt_|deploy apps\/|MODAL_RENDER/i;

export const EXPORT_UNAVAILABLE_FALLBACK =
  "Export is not available right now. Try again in a few minutes.";

export const REEL_PREPARE_FALLBACK =
  "We could not prepare your reel. Check your uploads and try again.";

export function sanitizeUserFacingError(
  message: string | undefined,
  fallback: string,
): string {
  const trimmed = (message ?? "").trim();
  if (!trimmed) return fallback;
  if (INFRA_PATTERN.test(trimmed)) return fallback;
  if (/^set [A-Z][A-Z0-9_]+/i.test(trimmed)) return fallback;
  return trimmed;
}