import type { EditRecipe, PhraseEdl } from "@cntnt/edit-recipe";
import {
  HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
  type CutListRow,
  type HouseTranscribeStubRow,
} from "@cntnt/pipeline";
import { encodeClientSttWavFromFile } from "../audio/clientSttWav";
import { MAX_STUDIO_INLINE_BYTES } from "@cntnt/pipeline";
import {
  DEFAULT_BRAND_HANDLE,
  PRODUCT_DISPLAY_NAME,
} from "../brand";
import {
  isAudioSource,
  isImageSource,
  isVideoSource,
} from "../studioSourceFiles";
import {
  shouldBlobUploadMedia,
  uploadStudioMediaToBlob,
  type StudioUploadProgress,
} from "./studioBlobUpload";
import {
  mapWithConcurrency,
  reportAggregateBlobUploadProgress,
  STUDIO_BLOB_UPLOAD_CONCURRENCY,
  studioFileKey,
} from "./studioUploadAggregate";
import { ApiResponseError, fetchJson } from "../fetchJson";

function housePrepareFailureMessage(
  status: number,
  apiError: string | undefined,
  persistOnly: boolean,
  analyzeBlocked?: boolean,
): string {
  if (analyzeBlocked) {
    return apiError?.trim() || HOUSE_TRANSCRIBE_BLOCKED_MESSAGE;
  }
  const trimmed = apiError?.trim();
  if (trimmed) return trimmed;
  const timedOut = status === 502 || status === 504;
  if (timedOut) {
    return persistOnly
      ? "Save timed out — try again."
      : "Analysis timed out — try again.";
  }
  if (status >= 500) {
    return persistOnly
      ? `Save failed (${status}). Try again.`
      : `Analysis failed (${status}). Try again.`;
  }
  return persistOnly
    ? "Could not save reel edits"
    : "Reel analysis failed. Try again.";
}

function rethrowPrepareFetchError(
  e: unknown,
  persistOnly: boolean,
  analyzeBlocked?: boolean,
): never {
  if (e instanceof ApiResponseError) {
    throw new Error(
      housePrepareFailureMessage(
        e.status,
        undefined,
        persistOnly,
        analyzeBlocked,
      ),
    );
  }
  throw e;
}

async function postHousePrepareJson(
  body: Record<string, unknown>,
  persistOnly: boolean,
): Promise<HousePrepareResponse & { error?: string }> {
  try {
    const { response, data } = await fetchJson<
      HousePrepareResponse & { error?: string; analyzeBlocked?: boolean }
    >("/api/media/house/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const err = new Error(
        housePrepareFailureMessage(
          response.status,
          data.error,
          persistOnly,
          data.analyzeBlocked,
        ),
      ) as Error & { analyzeBlocked?: boolean };
      if (data.analyzeBlocked) err.analyzeBlocked = true;
      throw err;
    }
    return data;
  } catch (e) {
    rethrowPrepareFetchError(
      e,
      persistOnly,
      (e as { analyzeBlocked?: boolean }).analyzeBlocked,
    );
  }
}

export interface HousePrepareResponse {
  houseProject: EditRecipe["houseProject"];
  cutList: CutListRow[];
  recipe: EditRecipe;
  stubPipeline?: boolean;
  transcribe?: HouseTranscribeStubRow[];
  reelTrimmedToTarget?: boolean;
  error?: string;
  /** HTTPS blob URLs from this session's client uploads, keyed by file name. */
  previewBlobUrlsByFileName?: Record<string, string>;
}

async function fileToBase64(file: File): Promise<string | undefined> {
  if (file.size > MAX_STUDIO_INLINE_BYTES) return undefined;
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function needsMediaBytes(file: File): boolean {
  return isAudioSource(file) || isVideoSource(file);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function attachClientSttWav(
  file: File,
): Promise<{ sttWavBase64?: string; sttWavBlobUrl?: string }> {
  if (!isAudioSource(file)) return {};
  const wav = await encodeClientSttWavFromFile(file);
  if (!wav?.length) return {};
  if (wav.length <= MAX_STUDIO_INLINE_BYTES) {
    return { sttWavBase64: uint8ToBase64(wav) };
  }
  const sttCopy = new Uint8Array(wav);
  const sttFile = new File([sttCopy], `stt-${file.name}.wav`, {
    type: "audio/wav",
  });
  const uploaded = await uploadStudioMediaToBlob(sttFile);
  return { sttWavBlobUrl: uploaded.blobUrl };
}

async function assetForInlineFile(file: File) {
  const mime = file.type || "application/octet-stream";
  const needsBytes = needsMediaBytes(file);
  const base64 = needsBytes ? await fileToBase64(file) : undefined;
  if (needsBytes && !base64 && file.size > MAX_STUDIO_INLINE_BYTES) {
    throw new Error(
      `${file.name} is too large to upload inline. Sign in so Studio can stream it to storage.`,
    );
  }
  const stt = needsBytes && isAudioSource(file) ? await attachClientSttWav(file) : {};
  return {
    name: file.name,
    mime,
    ...(base64 ? { base64 } : {}),
    ...(needsBytes && !base64 ? { contentLength: file.size } : {}),
    ...stt,
  };
}

export async function prepareHouseReelViaApi(
  files: File[],
  options: {
    runId?: string;
    recipe?: EditRecipe;
    brief?: string;
    brand?: { name: string; handle: string };
    onUploadProgress?: StudioUploadProgress;
    /** Fires after all client uploads/base64 prep, before POST /api/media/house/prepare */
    onUploadsComplete?: () => void;
  } = {},
): Promise<HousePrepareResponse> {
  const media = files.filter(
    (f) => isVideoSource(f) || isAudioSource(f) || isImageSource(f),
  );
  if (media.length === 0) {
    throw new Error("Upload video, audio, or stills to analyze the reel");
  }

  const orderedMedia = [...media].sort(
    (a, b) =>
      Number(shouldBlobUploadMedia(b)) - Number(shouldBlobUploadMedia(a)) ||
      b.size - a.size,
  );

  const blobFiles = orderedMedia.filter(
    (file) => needsMediaBytes(file) && shouldBlobUploadMedia(file),
  );
  const loadedByKey = new Map<string, number>();
  const blobAssetByKey = new Map<
    string,
    {
      name: string;
      mime: string;
      blobUrl: string;
      contentLength: number;
    }
  >();

  if (blobFiles.length > 0) {
    reportAggregateBlobUploadProgress(
      blobFiles,
      loadedByKey,
      options.onUploadProgress,
    );
    await mapWithConcurrency(
      blobFiles,
      STUDIO_BLOB_UPLOAD_CONCURRENCY,
      async (file) => {
        const key = studioFileKey(file);
        const mime = file.type || "application/octet-stream";
        const uploaded = await uploadStudioMediaToBlob(file, (info) => {
          loadedByKey.set(key, info.loaded);
          reportAggregateBlobUploadProgress(
            blobFiles,
            loadedByKey,
            options.onUploadProgress,
          );
        });
        loadedByKey.set(key, file.size);
        reportAggregateBlobUploadProgress(
          blobFiles,
          loadedByKey,
          options.onUploadProgress,
        );
        const stt =
          isAudioSource(file) ? await attachClientSttWav(file) : {};
        blobAssetByKey.set(key, {
          name: file.name,
          mime,
          blobUrl: uploaded.blobUrl,
          contentLength: uploaded.contentLength,
          ...stt,
        });
      },
    );
  }

  const assets = [];
  for (const file of orderedMedia) {
    const key = studioFileKey(file);
    const blobAsset = blobAssetByKey.get(key);
    if (blobAsset) {
      assets.push(blobAsset);
    } else {
      assets.push(await assetForInlineFile(file));
    }
  }

  options.onUploadsComplete?.();

  const data = await postHousePrepareJson(
    {
      assets,
      runId: options.runId,
      recipe: options.recipe,
      vocabularyHint: options.brief,
      brand: options.brand ?? {
        name: PRODUCT_DISPLAY_NAME,
        handle: DEFAULT_BRAND_HANDLE,
      },
    },
    false,
  );
  const previewBlobUrlsByFileName: Record<string, string> = {};
  for (const asset of blobAssetByKey.values()) {
    previewBlobUrlsByFileName[asset.name] = asset.blobUrl;
  }
  return { ...data, previewBlobUrlsByFileName };
}

export async function persistHouseProjectViaApi(
  runId: string,
  recipe: EditRecipe,
  patch: {
    phrases?: PhraseEdl[];
    phraseOrder?: string[];
    cutListApproved?: boolean;
    whooshEnabled?: boolean;
    endCard?: { start: number; hold: number };
    exportTier?: "master" | "chat" | "small";
  },
): Promise<HousePrepareResponse> {
  return postHousePrepareJson(
    {
      persistOnly: true,
      runId,
      recipe,
      ...patch,
    },
    true,
  );
}