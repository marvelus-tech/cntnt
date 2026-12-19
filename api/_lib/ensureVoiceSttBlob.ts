import { put } from "@vercel/blob";
import { inferTranscribeUploadMeta } from "@cntnt/pipeline";
import type { HousePrepareAsset } from "@cntnt/pipeline/reel/prepare";
import { blobAccess } from "./blobAccess.js";
import { hasBlobToken } from "./mediaJobs.js";

/** Match pipeline `classifyAsset` voice branch for STT blob backfill. */
export function isVoiceAssetForStt(asset: HousePrepareAsset): boolean {
  const lower = asset.name.toLowerCase();
  if (/^voiceover-/i.test(asset.name)) return true;
  if (asset.mime.startsWith("audio/")) return true;
  if (/\.(m4a|wav|mp3|aac)$/i.test(lower)) return true;
  return false;
}

/**
 * Inline Studio uploads omit `blobUrl`; xAI STT needs a public HTTPS url= first.
 * Upload voice bytes once when keyed, before prepareHouseReel transcribe.
 */
export async function ensureVoiceBlobUrlsForStt(
  assets: HousePrepareAsset[],
  userId: string,
  env: NodeJS.ProcessEnv,
): Promise<HousePrepareAsset[]> {
  if (!env.XAI_API_KEY?.trim() || !hasBlobToken(env)) {
    return assets;
  }
  const out: HousePrepareAsset[] = [];
  for (const asset of assets) {
    if (asset.blobUrl?.trim().startsWith("https://")) {
      out.push(asset);
      continue;
    }
    if (!asset.rawBytes?.length || !isVoiceAssetForStt(asset)) {
      out.push(asset);
      continue;
    }
    const safeName = asset.name.replace(/[^\w.\-()+ ]+/g, "_").slice(0, 120);
    const path = `house-stt/${userId}/${Date.now()}-${safeName}`;
    const uploadMeta = inferTranscribeUploadMeta(
      asset.rawBytes,
      asset.name,
      asset.mime,
    );
    const blob = await put(path, asset.rawBytes, {
      access: blobAccess(env),
      contentType: uploadMeta.mime,
      allowOverwrite: true,
    });
    out.push({ ...asset, blobUrl: blob.url });
  }
  return out;
}