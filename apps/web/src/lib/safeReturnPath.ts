/**
 * Validates in-app return paths for sign-in redirects.
 * Must be a relative path starting with `/` but not `//` (open redirect guard).
 */
export function safeReturnPath(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//")) return null;
  if (trimmed.includes("://")) return null;
  if (trimmed.includes("\\")) return null;
  return trimmed;
}

/** Sign-in URL that returns to `returnPath` after magic-link auth when valid. */
export function signInHref(returnPath?: string | null): string {
  const safe = safeReturnPath(returnPath ?? null);
  if (!safe) return "/sign-in";
  return `/sign-in?next=${encodeURIComponent(safe)}`;
}