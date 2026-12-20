export async function fetchStudioPreviewProxy(input: {
  inputUrl: string;
  filename?: string;
  maxSec?: number;
}): Promise<string | undefined> {
  const res = await fetch("/api/media/house/preview-proxy", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inputUrl: input.inputUrl,
      filename: input.filename,
      maxSec: input.maxSec,
    }),
  });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { previewMp4Url?: string };
  return data.previewMp4Url?.startsWith("https://") ?
      data.previewMp4Url
    : undefined;
}