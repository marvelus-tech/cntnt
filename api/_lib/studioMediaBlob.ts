import {
  MAX_STUDIO_INLINE_BYTES,
  MAX_STUDIO_MEDIA_BYTES,
} from "@cntnt/pipeline";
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

export async function resolvePrepareAssetsFromBlob(
  assets: HousePrepareAsset[],
): Promise<HousePrepareAsset[]> {
  const resolved: HousePrepareAsset[] = [];
  for (const asset of assets) {
    if (asset.base64) {
      const bytes = Buffer.byteLength(asset.base64, "base64");
      if (bytes > MAX_STUDIO_INLINE_BYTES) {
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
      if (expected <= 0 || expected > MAX_STUDIO_MEDIA_BYTES) {
        throw new Error(`Asset ${asset.name} exceeds the media size limit`);
      }
      const res = await fetch(asset.blobUrl);
      if (!res.ok) {
        throw new Error(`Could not fetch ${asset.name} from storage`);
      }
      const rawBytes = Buffer.from(await res.arrayBuffer());
      if (rawBytes.byteLength > MAX_STUDIO_MEDIA_BYTES) {
        throw new Error(`Asset ${asset.name} exceeds the media size limit`);
      }
      if (
        expected > 0 &&
        Math.abs(rawBytes.byteLength - expected) > Math.max(1024, expected * 0.02)
      ) {
        throw new Error(`Asset ${asset.name} size did not match the upload`);
      }
      resolved.push({
        name: asset.name,
        mime: asset.mime,
        blobUrl: asset.blobUrl,
        contentLength: asset.contentLength,
        rawBytes,
      });
      continue;
    }
    resolved.push(asset);
  }
  return resolved;
}