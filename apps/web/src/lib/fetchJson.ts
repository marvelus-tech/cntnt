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
        : snippet
          ? snippet
          : `Request failed (${response.status})`,
      response.status,
    );
  }

  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new ApiResponseError(
      "Server returned invalid JSON. Try again in a moment.",
      response.status,
    );
  }

  return { response, data };
}