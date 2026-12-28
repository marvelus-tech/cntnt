export function isBlobNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const message =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  if (message.includes("not found") || message.includes("404")) return true;
  if ("status" in error && error.status === 404) return true;
  if ("statusCode" in error && error.statusCode === 404) return true;
  return false;
}