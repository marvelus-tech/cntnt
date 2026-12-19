import { MAX_STUDIO_MEDIA_BYTES } from "../studioLimits.js";

export interface FetchStudioBlobOptions {
  name: string;
  /** Declared upload size when known (Studio direct upload). */
  contentLength?: number;
  maxBytes?: number;
}

/**
 * Download a trusted Studio blob for server-side extract/STT (voice tracks only).
 */
export async function fetchStudioBlobBytes(
  blobUrl: string,
  opts: FetchStudioBlobOptions,
): Promise<Buffer | undefined> {
  const cap = opts.maxBytes ?? MAX_STUDIO_MEDIA_BYTES;
  const expected = opts.contentLength ?? 0;
  if (expected > cap) {
    return undefined;
  }

  const res = await fetch(blobUrl);
  if (!res.ok) {
    throw new Error(
      `Could not fetch ${opts.name} from storage (HTTP ${res.status})`,
    );
  }
  const headerLen = Number(res.headers.get("content-length") ?? 0);
  if (headerLen > cap) {
    return undefined;
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > cap) {
    return undefined;
  }
  if (
    expected > 0 &&
    Math.abs(body.length - expected) > Math.max(1024, expected * 0.02)
  ) {
    throw new Error(`Asset ${opts.name} size did not match the upload`);
  }
  return body;
}