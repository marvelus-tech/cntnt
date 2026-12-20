import { MAX_STUDIO_MEDIA_BYTES } from "@cntnt/pipeline";
import { MAX_STUDIO_SERVER_INLINE_BASE64_BYTES } from "@cntnt/pipeline/studioLimits";
import type { HousePrepareAsset } from "@cntnt/pipeline/reel/prepare";

const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

export function isTrustedStudioBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "public.blob.vercel-storage.com" ||
        parsed.hostname.endsWith(BLOB_HOST_SUFFIX))
    );
  } catch {
    return false;
  }
}

function assertExpectedBlobSize(name: string, expected: number): void {
  if (expected <= 0 || expected > MAX_STUDIO_MEDIA_BYTES) {
    throw new Error(`Asset ${name} exceeds the media size limit`);
  }
}

function assertBlobSizeMatches(
  name: string,
  expected: number,
  actual: number,
): void {
  if (actual > MAX_STUDIO_MEDIA_BYTES) {
    throw new Error(`Asset ${name} exceeds the media size limit`);
  }
  if (
    expected > 0 &&
    Math.abs(actual - expected) > Math.max(1024, expected * 0.02)
  ) {
    throw new Error(`Asset ${name} size did not match the upload`);
  }
}

/** Lightweight reachability check; avoids downloading large clips on prepare. */
async function assertStudioBlobReachable(
  blobUrl: string,
  name: string,
  expected: number,
): Promise<void> {
  assertExpectedBlobSize(name, expected);

  const headRes = await fetch(blobUrl, { method: "HEAD" });
  if (!headRes.ok) {
    throw new Error(`Could not fetch ${name} from storage`);
  }
  const lenHeader = headRes.headers.get("content-length");
  if (lenHeader) {
    const actual = Number(lenHeader);
    if (!Number.isNaN(actual) && actual > 0) {
      assertBlobSizeMatches(name, expected, actual);
    }
  }
}

export async function resolvePrepareAssetsFromBlob(
  assets: HousePrepareAsset[],
): Promise<HousePrepareAsset[]> {
  const resolved: HousePrepareAsset[] = [];
  for (const asset of assets) {
    if (asset.base64) {
      const bytes = Buffer.byteLength(asset.base64, "base64");
      if (bytes > MAX_STUDIO_SERVER_INLINE_BASE64_BYTES) {
        throw new Error(
          `Asset ${asset.name} is too large for inline upload. Use Studio direct upload.`,
        );
      }
      resolved.push({ ...asset, rawBytes: Buffer.from(asset.base64, "base64") });
      continue;
    }
    if (asset.blobUrl) {
      if (!isTrustedStudioBlobUrl(asset.blobUrl)) {
        throw new Error(`Asset ${asset.name} has an invalid storage URL`);
      }
      const expected = asset.contentLength ?? 0;
      await assertStudioBlobReachable(asset.blobUrl, asset.name, expected);
      resolved.push({
        name: asset.name,
        mime: asset.mime,
        blobUrl: asset.blobUrl,
        contentLength: asset.contentLength,
        sttWavBase64: asset.sttWavBase64,
        sttWavBlobUrl: asset.sttWavBlobUrl,
      });
      continue;
    }
    resolved.push(asset);
  }
  return resolved;
}