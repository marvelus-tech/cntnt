const VERCEL_EDGE_REQUEST_ID = /\b[a-z]{3}\d::[\w-]+\b/i;

/** Hide Vercel platform NOT_FOUND bodies (plain text + request id) from users. */
export function sanitizeClientErrorMessage(text: string, status: number): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return `Request failed (${status})`;
  }
  const looksVercelNotFound =
    trimmed.includes("The page could not be found") ||
    (/\bNOT_FOUND\b/.test(trimmed) && VERCEL_EDGE_REQUEST_ID.test(trimmed));
  if (looksVercelNotFound) {
    return "Couldn't complete the request. Try again.";
  }
  return trimmed.slice(0, 160);
}

export class ApiResponseError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiResponseError";
    this.status = status;
  }
}

/** Parse fetch bodies that may be HTML or plain text (proxy/5xx) instead of JSON. */
export async function fetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{ response: Response; data: T }> {
  const response = await fetch(input, init);
  const contentType = response.headers.get("content-type") ?? "";
  const text = await response.text();

  if (
    !contentType.includes("application/json") &&
    !contentType.includes("+json")
  ) {
    const snippet = text.trim().slice(0, 160);
    const looksHtml = snippet.startsWith("<") || snippet.includes("<!DOCTYPE");
    throw new ApiResponseError(
      looksHtml
        ? `Server returned an error page (${response.status}). Try again in a moment.`
        : sanitizeClientErrorMessage(text, response.status),
      response.status,
    );
  }

  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new ApiResponseError(
      "The server sent an unexpected response. Try again in a moment.",
      response.status,
    );
  }

  return { response, data };
}