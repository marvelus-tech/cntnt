import type { EditRecipe, PhraseEdl } from "@cntnt/edit-recipe";
import {
  HOUSE_TRANSCRIBE_BLOCKED_MESSAGE,
  type CutListRow,
  type HouseTranscribeStubRow,
} from "@cntnt/pipeline";
import {
  MAX_STUDIO_GUEST_INLINE_TOTAL_BYTES,
  MAX_STUDIO_PREPARE_JSON_CHARS,
  MAX_STUDIO_SIGNED_INLINE_BASE64_BYTES,
  MAX_STUDIO_STT_WAV_INLINE_BYTES,
} from "@cntnt/pipeline";
import { encodeClientSttWavFromFile } from "../audio/clientSttWav";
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
  isStudioBlobUploadAvailable,
  shouldBlobUploadMedia,
  uploadStudioMediaToBlob,
  type StudioUploadProgress,
} from "./studioBlobUpload";
import {
  mapWithConcurrency,
  STUDIO_BLOB_UPLOAD_CONCURRENCY,
  studioFileKey,
  type StudioUploadUiUpdate,
} from "./studioUploadAggregate";
import { StudioUploadProgressTracker } from "../studioUploadProgress";
import { ApiResponseError, fetchJson } from "../fetchJson";

export type PrepareError = Error & {
  status?: number;
  analyzeBlocked?: boolean;
};

const MEDIA_PROBE_VALIDATION_USER_MESSAGE =
  "We could not read media metadata from your upload. Try re-uploading your voice and clips, or use MP4/M4A when possible.";

/** Hide raw Zod issue blobs from Studio while keeping them in API responses for logs. */
export function sanitizeHousePrepareApiError(
  apiError: string | undefined,
): string | undefined {
  const trimmed = apiError?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("[") && trimmed.includes("invalid_type")) {
    console.warn("[studio] house prepare validation error", trimmed.slice(0, 500));
    return MEDIA_PROBE_VALIDATION_USER_MESSAGE;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.includes("invalid_type") &&
    lower.includes("received null") &&
    lower.includes("mediaprobe")
  ) {
    console.warn("[studio] house prepare mediaProbe validation", trimmed.slice(0, 500));
    return MEDIA_PROBE_VALIDATION_USER_MESSAGE;
  }
  if (
    lower.includes("expected number") &&
    lower.includes("received null") &&
    (lower.includes("rotation") || lower.includes("width"))
  ) {
    console.warn("[studio] house prepare probe nulls", trimmed.slice(0, 500));
    return MEDIA_PROBE_VALIDATION_USER_MESSAGE;
  }
  return trimmed;
}

function housePrepareFailureMessage(
  status: number,
  apiError: string | undefined,
  persistOnly: boolean,
  analyzeBlocked?: boolean,
): string {
  if (analyzeBlocked) {
    return apiError?.trim() || HOUSE_TRANSCRIBE_BLOCKED_MESSAGE;
  }
  const trimmed = sanitizeHousePrepareApiError(apiError);
  if (trimmed) return trimmed;
  if (status === 413) {
    return persistOnly
      ? "Save payload is too large. Try again with a smaller edit."
      : "That upload is too large to send in one request. Sign in so Studio can stream your clip, or use a smaller file.";
  }
  const timedOut = status === 502 || status === 504;
  if (timedOut) {
    return persistOnly
      ? "Save timed out. Try again."
      : "Analysis timed out. Try again.";
  }
  if (status >= 500) {
    return persistOnly ? "Save failed. Try again." : "Analysis failed. Try again.";
  }
  if (status === 401) {
    return "Sign in required";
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
    const err = new Error(
      housePrepareFailureMessage(
        e.status,
        undefined,
        persistOnly,
        analyzeBlocked,
      ),
    ) as PrepareError;
    err.status = e.status;
    throw err;
  }
  throw e;
}

async function postHousePrepareJson(
  body: Record<string, unknown>,
  persistOnly: boolean,
): Promise<HousePrepareResponse & { error?: string }> {
  const serialized = JSON.stringify(body);
  if (serialized.length >= MAX_STUDIO_PREPARE_JSON_CHARS) {
    const err = new Error(
      "That reel is too large to prepare in one request. Sign in so Studio can stream your clips, or remove a file and try again.",
    ) as PrepareError;
    err.status = 413;
    throw err;
  }

  try {
    const { response, data } = await fetchJson<
      HousePrepareResponse & { error?: string; analyzeBlocked?: boolean }
    >("/api/media/house/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: serialized,
    });
    if (!response.ok) {
      const err = new Error(
        housePrepareFailureMessage(
          response.status,
          data.error,
          persistOnly,
          data.analyzeBlocked,
        ),
      ) as PrepareError;
      err.status = response.status;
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

async function fileToBase64(
  file: File,
  maxBytes: number,
): Promise<string | undefined> {
  if (file.size > maxBytes) return undefined;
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
  signedIn: boolean,
  onSttUpload?: StudioUploadProgress,
): Promise<{ sttWavBase64?: string; sttWavBlobUrl?: string }> {
  if (!isAudioSource(file)) return {};
  const wav = await encodeClientSttWavFromFile(file);
  if (!wav?.length) return {};
  if (!signedIn && wav.length > MAX_STUDIO_STT_WAV_INLINE_BYTES) {
    throw new Error("Sign in to upload clips over 3 MB");
  }
  if (wav.length <= MAX_STUDIO_STT_WAV_INLINE_BYTES) {
    return { sttWavBase64: uint8ToBase64(wav) };
  }
  const sttCopy = new Uint8Array(wav);
  const sttFile = new File([sttCopy], `stt-${file.name}.wav`, {
    type: "audio/wav",
  });
  const uploaded = await uploadStudioMediaToBlob(sttFile, (info) => {
    onSttUpload?.(info);
  });
  return { sttWavBlobUrl: uploaded.blobUrl };
}

async function assetForInlineFile(
  file: File,
  opts: { signedIn: boolean; inlineMaxBytes: number },
) {
  const mime = file.type || "application/octet-stream";
  const needsBytes = needsMediaBytes(file);
  const base64 = needsBytes
    ? await fileToBase64(file, opts.inlineMaxBytes)
    : undefined;
  if (needsBytes && !base64 && file.size > opts.inlineMaxBytes) {
    throw new Error(
      opts.signedIn
        ? `${file.name} is too large to upload inline. Sign in so Studio can stream it to storage.`
        : "Sign in to upload clips over 3 MB",
    );
  }
  const stt =
    needsBytes && isAudioSource(file)
      ? await attachClientSttWav(file, opts.signedIn)
      : {};
  return {
    name: file.name,
    mime,
    ...(base64 ? { base64 } : {}),
    ...(needsBytes && !base64 ? { contentLength: file.size } : {}),
    ...stt,
  };
}

function assertGuestInlineBudget(files: File[]): void {
  let total = 0;
  for (const file of files) {
    if (isVideoSource(file) || isAudioSource(file) || isImageSource(file)) {
      total += file.size;
    }
  }
  if (total > MAX_STUDIO_GUEST_INLINE_TOTAL_BYTES) {
    throw new Error("Sign in to upload clips over 3 MB");
  }
}

export async function prepareHouseReelViaApi(
  files: File[],
  options: {
    runId?: string;
    recipe?: EditRecipe;
    brief?: string;
    brand?: { name: string; handle: string };
    onUploadProgress?: StudioUploadProgress;
    onUploadUi?: (info: StudioUploadUiUpdate) => void;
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

  const signedIn = await isStudioBlobUploadAvailable();
  if (!signedIn) {
    assertGuestInlineBudget(media);
  }

  const inlineMaxBytes = signedIn
    ? MAX_STUDIO_SIGNED_INLINE_BASE64_BYTES
    : MAX_STUDIO_GUEST_INLINE_TOTAL_BYTES;

  const blobFiles = media.filter((file) => shouldBlobUploadMedia(file, signedIn));
  const orderedMedia = [...media].sort(
    (a, b) =>
      Number(shouldBlobUploadMedia(b, signedIn)) -
        Number(shouldBlobUploadMedia(a, signedIn)) ||
      b.size - a.size,
  );
  const extraBytesByKey = new Map<string, number>();
  const blobAssetByKey = new Map<
    string,
    {
      name: string;
      mime: string;
      blobUrl: string;
      contentLength: number;
      sttWavBase64?: string;
      sttWavBlobUrl?: string;
    }
  >();

  const uploadTracker = new StudioUploadProgressTracker(
    blobFiles,
    extraBytesByKey,
    options.onUploadUi,
    options.onUploadProgress,
  );

  if (blobFiles.length > 0) {
    for (const file of blobFiles) {
      if (!isAudioSource(file)) continue;
      const wav = await encodeClientSttWavFromFile(file);
      if (wav?.length && wav.length > MAX_STUDIO_STT_WAV_INLINE_BYTES) {
        extraBytesByKey.set(studioFileKey(file), wav.length);
      }
    }

    uploadTracker.reportFileBytes(blobFiles[0]!, 0);

    await mapWithConcurrency(
      blobFiles,
      STUDIO_BLOB_UPLOAD_CONCURRENCY,
      async (file) => {
        const key = studioFileKey(file);
        const mime = file.type || "application/octet-stream";
        const uploaded = await uploadStudioMediaToBlob(file, (info) => {
          uploadTracker.reportFileBytes(file, info.loaded);
        });
        uploadTracker.reportFileBytes(file, file.size);
        const stt = isAudioSource(file)
          ? await attachClientSttWav(file, true, (info) => {
              uploadTracker.reportFileBytes(file, file.size + info.loaded);
            })
          : {};
        uploadTracker.markFileBytesComplete(file);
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

  uploadTracker.startServerProcessing();
  options.onUploadsComplete?.();

  const assets = [];
  for (const file of orderedMedia) {
    const key = studioFileKey(file);
    const blobAsset = blobAssetByKey.get(key);
    if (blobAsset) {
      assets.push(blobAsset);
    } else {
      assets.push(await assetForInlineFile(file, { signedIn, inlineMaxBytes }));
    }
  }

  let data: HousePrepareResponse & { error?: string };
  try {
    data = await postHousePrepareJson(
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
  } finally {
    uploadTracker.stop();
  }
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