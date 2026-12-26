import { coerceModalMediaProbe } from "@cntnt/edit-recipe";

/**
 * Trigger Modal render worker when credentials are present.
 * Falls back to local-mock completion in dev/CI.
 */
export interface ModalRenderTriggerResult {
  ok: boolean;
  modalCallId?: string;
  stub?: boolean;
  hint?: string;
  status?: string;
  outputMp4Url?: string;
  outputMp4Base64?: string;
  qaGates?: { pass: boolean; failures: string[] };
  plan?: Record<string, unknown>;
}

export const DEFAULT_MODAL_RENDER_TIMEOUT_MS = 240_000;

export function resolveModalRenderTimeoutMs(env: NodeJS.ProcessEnv): number {
  const raw = env.MODAL_RENDER_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_MODAL_RENDER_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 5_000) {
    return DEFAULT_MODAL_RENDER_TIMEOUT_MS;
  }
  return Math.min(parsed, 600_000);
}

export function hasModalPreviewTranscode(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.MODAL_TOKEN_SECRET?.trim() && resolveModalPreviewWebUrl(env),
  );
}

const MODAL_PREVIEW_DERIVE_RULES: ReadonlyArray<{ match: string; replace: string }> = [
  { match: "-extract-audio-web", replace: "-preview-clip-web" },
  { match: "-probe-media-web", replace: "-preview-clip-web" },
  { match: "-render-web", replace: "-preview-clip-web" },
  { match: "extract_audio_web", replace: "preview_clip_web" },
  { match: "probe_media_web", replace: "preview_clip_web" },
  { match: "render_web", replace: "preview_clip_web" },
];

/** Derive Modal `preview_clip_web` URL from another deployed web endpoint on the same app. */
export function deriveModalPreviewWebUrlFromBase(baseUrl: string): string | undefined {
  const trimmed = baseUrl.trim();
  if (!trimmed) return undefined;
  for (const rule of MODAL_PREVIEW_DERIVE_RULES) {
    if (trimmed.includes(rule.match)) {
      return trimmed.replace(rule.match, rule.replace);
    }
  }
  return undefined;
}

export function resolveModalPreviewWebUrl(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.MODAL_PREVIEW_WEB_URL?.trim();
  if (explicit) return explicit;
  const candidates = [
    env.MODAL_RENDER_WEB_URL,
    env.MODAL_PROBE_WEB_URL,
    env.MODAL_EXTRACT_WEB_URL,
  ];
  for (const raw of candidates) {
    const derived = deriveModalPreviewWebUrlFromBase(raw ?? "");
    if (derived) return derived;
  }
  return undefined;
}

function summarizeModalHttpError(status: number, bodyText: string): string {
  const snippet = bodyText.trim().slice(0, 400);
  if (!snippet) return `Modal render HTTP ${status}`;
  try {
    const parsed = JSON.parse(snippet) as {
      error?: string;
      detail?: string;
      message?: string;
    };
    const structured =
      parsed.error ?? parsed.detail ?? parsed.message ?? undefined;
    if (structured) {
      return `Modal render HTTP ${status}: ${structured}`;
    }
  } catch {
    // keep raw snippet
  }
  return `Modal render HTTP ${status}: ${snippet}`;
}

export async function triggerModalRender(
  jobId: string,
  recipeJson: string,
  env: NodeJS.ProcessEnv,
): Promise<ModalRenderTriggerResult> {
  const appId = env.MODAL_RENDER_APP_ID ?? "cntnt-render";
  const fnName = env.MODAL_RENDER_FUNCTION ?? "render_recipe";

  if (!env.MODAL_TOKEN_ID || !env.MODAL_TOKEN_SECRET) {
    return {
      ok: false,
      stub: true,
      hint: "Set MODAL_TOKEN_ID and MODAL_TOKEN_SECRET to trigger real renders",
    };
  }

  // Modal HTTP webhook pattern (user deploys worker with web endpoint)
  const base = env.MODAL_RENDER_WEB_URL;
  if (!base) {
    return {
      ok: false,
      stub: true,
      hint: `Deploy apps/render-worker and set MODAL_RENDER_WEB_URL (app ${appId}/${fnName})`,
    };
  }

  const res = await postModalWebJson(
    base,
    { jobId, recipe: JSON.parse(recipeJson) as object },
    env,
    { timeoutMs: resolveModalRenderTimeoutMs(env) },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const hint = summarizeModalHttpError(res.status, text);
    console.error(
      JSON.stringify({
        event: "cntnt_modal_render_http_error",
        jobId,
        status: res.status,
        body: text.slice(0, 2000),
      }),
    );
    return {
      ok: false,
      hint,
      status: "failed",
    };
  }
  const body = (await res.json()) as {
    callId?: string;
    status?: string;
    outputMp4Url?: string | null;
    outputMp4Base64?: string;
    jobId?: string;
    error?: string;
    plan?: {
      qaGates?: { pass: boolean; failures: string[] };
      [key: string]: unknown;
    };
  };
  const modalCallId = body.callId ?? `modal_${jobId}`;
  const qaGates = body.plan?.qaGates;
  if (body.status === "failed") {
    return {
      ok: false,
      modalCallId,
      status: body.status,
      hint: body.error ?? qaGates?.failures?.join("; ") ?? "Modal render failed QA",
      qaGates,
      plan: body.plan,
    };
  }
  if (body.status === "succeeded" && qaGates && !qaGates.pass) {
    return {
      ok: false,
      modalCallId,
      status: "failed",
      hint: qaGates.failures.join("; ") || "Export QA gates failed",
      qaGates,
      plan: body.plan,
    };
  }
  if (body.status === "succeeded" && body.outputMp4Url) {
    return {
      ok: true,
      modalCallId,
      status: body.status,
      outputMp4Url: body.outputMp4Url,
      qaGates,
      plan: body.plan,
    };
  }
  if (body.status === "succeeded" && body.outputMp4Base64) {
    return {
      ok: true,
      modalCallId,
      status: body.status,
      outputMp4Base64: body.outputMp4Base64,
      qaGates,
      plan: body.plan,
    };
  }
  if (body.status === "succeeded") {
    return {
      ok: true,
      modalCallId,
      status: body.status,
      hint: "Render finished on Modal but no outputMp4Url; set BLOB_READ_WRITE_TOKEN (and BLOB_ACCESS) on the Modal worker",
    };
  }
  return { ok: true, modalCallId, status: body.status };
}

export interface ModalPreviewClipResult {
  ok: boolean;
  previewMp4Url?: string;
  previewMp4Base64?: string;
  error?: string;
}

export async function transcodePreviewClipViaModal(
  inputUrl: string,
  filename: string,
  env: NodeJS.ProcessEnv,
  options: { jobId?: string; maxSec?: number } = {},
): Promise<ModalPreviewClipResult> {
  const base = resolveModalPreviewWebUrl(env);
  if (!env.MODAL_TOKEN_SECRET?.trim() || !base) {
    return { ok: false, error: "Modal preview transcode not configured" };
  }
  if (!inputUrl.startsWith("https://")) {
    return { ok: false, error: "preview proxy requires HTTPS inputUrl" };
  }
  const jobId = options.jobId ?? `preview_${Date.now()}`;
  try {
    const res = await postModalWebJson(
      base,
      {
        jobId,
        inputUrl,
        filename,
        maxSec: options.maxSec ?? 45,
      },
      env,
      { timeoutMs: resolveModalRenderTimeoutMs(env) },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return {
        ok: false,
        error: summarizeModalHttpError(res.status, text),
      };
    }
    const body = (await res.json()) as {
      status?: string;
      previewMp4Url?: string;
      previewMp4Base64?: string;
      error?: string;
    };
    if (body.status === "ready" && body.previewMp4Url) {
      return { ok: true, previewMp4Url: body.previewMp4Url };
    }
    if (body.status === "ready" && body.previewMp4Base64) {
      return { ok: true, previewMp4Base64: body.previewMp4Base64 };
    }
    return { ok: false, error: body.error ?? "Modal preview transcode failed" };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Modal preview request failed",
    };
  }
}

export async function mockRenderComplete(
  jobId: string,
): Promise<{ outputMp4Url: string }> {
  return {
    outputMp4Url: `https://example.com/mock/${jobId}.mp4`,
  };
}

export interface ModalAudioExtractResult {
  ok: boolean;
  wavBytes?: Buffer;
  quietStretches?: Array<[number, number]>;
  noiseProfileWindow?: [number, number];
  error?: string;
}

/** HTTPS endpoint for Modal `extract_audio_web` (see apps/render-worker/modal_app.py). */
export function resolveModalExtractWebUrl(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.MODAL_EXTRACT_WEB_URL?.trim();
  if (explicit) return explicit;
  const render = env.MODAL_RENDER_WEB_URL?.trim();
  if (render?.includes("-render-web")) {
    return render.replace("-render-web", "-extract-audio-web");
  }
  if (render?.includes("render_web")) {
    return render.replace("render_web", "extract_audio_web");
  }
  return undefined;
}

export function hasModalAudioExtract(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.MODAL_TOKEN_SECRET?.trim() && resolveModalExtractWebUrl(env),
  );
}

/** HTTPS endpoint for Modal `probe_media_web`. */
export function resolveModalProbeWebUrl(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.MODAL_PROBE_WEB_URL?.trim();
  if (explicit) return explicit;
  const extract = resolveModalExtractWebUrl(env);
  if (extract?.includes("extract_audio_web")) {
    return extract.replace("extract_audio_web", "probe_media_web");
  }
  const render = env.MODAL_RENDER_WEB_URL?.trim();
  if (render?.includes("-render-web")) {
    return render.replace("-render-web", "-probe-media-web");
  }
  if (render?.includes("render_web")) {
    return render.replace("render_web", "probe_media_web");
  }
  return undefined;
}

export function hasModalMediaProbe(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.MODAL_TOKEN_SECRET?.trim() && resolveModalProbeWebUrl(env),
  );
}

export interface ModalMediaProbeResult {
  ok: boolean;
  probe?: Record<string, unknown>;
  error?: string;
}

export async function probeMediaViaModal(
  inputBytes: Buffer,
  filename: string,
  logicalPath: string,
  env: NodeJS.ProcessEnv,
  options: ExtractAudioViaModalOptions = {},
): Promise<ModalMediaProbeResult> {
  const base = resolveModalProbeWebUrl(env);
  if (!env.MODAL_TOKEN_SECRET?.trim() || !base) {
    return { ok: false, error: "Modal probe not configured" };
  }
  const inputUrl = options.inputUrl?.trim();
  const useInputUrl = Boolean(inputUrl?.startsWith("https://") && !inputBytes.length);
  if (!useInputUrl && !inputBytes.length) {
    return { ok: false, error: "Modal probe missing input bytes or inputUrl" };
  }
  const payload: Record<string, string> = {
    jobId: `probe_${Date.now()}`,
    filename,
    logicalPath,
  };
  if (useInputUrl && inputUrl) {
    payload.inputUrl = inputUrl;
  } else {
    payload.inputB64 = inputBytes.toString("base64");
  }
  try {
    const res = await postModalWebJson(base, payload, env, {
      timeoutMs: resolveModalExtractTimeoutMs(env),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Modal probe HTTP ${res.status}${text ? ` ${text.slice(0, 200)}` : ""}`,
      };
    }
    const body = (await res.json()) as {
      status?: string;
      probe?: Record<string, unknown>;
      error?: string;
    };
    if (body.status !== "ready" || !body.probe) {
      return { ok: false, error: body.error ?? "Modal probe failed" };
    }
    return { ok: true, probe: coerceModalMediaProbe(body.probe) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Modal probe request failed",
    };
  }
}

const MODAL_MAX_REDIRECTS = 20;

/** Wall-clock budget for Modal web POST + redirect polls (ms). Env override for prepare extract. */
export const DEFAULT_MODAL_EXTRACT_TIMEOUT_MS = 30_000;

export function resolveModalExtractTimeoutMs(env: NodeJS.ProcessEnv): number {
  const raw = env.MODAL_EXTRACT_TIMEOUT_MS?.trim();
  if (!raw) return DEFAULT_MODAL_EXTRACT_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 50) {
    return DEFAULT_MODAL_EXTRACT_TIMEOUT_MS;
  }
  return Math.min(parsed, 240_000);
}

/** Extra attempts after the first (default 0 — retries burn prepare wall clock on Vercel). */
export function resolveModalExtractRetryCount(env: NodeJS.ProcessEnv): number {
  const raw = env.MODAL_EXTRACT_RETRY?.trim();
  if (raw === "0" || raw === "") return 0;
  if (raw === "1") return 1;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(2, Math.floor(parsed)));
}

/** Total Modal extract wall clock across all attempts (default = per-attempt timeout, not N×). */
export function resolveModalExtractTotalBudgetMs(env: NodeJS.ProcessEnv): number {
  const raw = env.MODAL_EXTRACT_TOTAL_BUDGET_MS?.trim();
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 5_000) {
      return Math.min(parsed, 240_000);
    }
  }
  return resolveModalExtractTimeoutMs(env);
}

function isRetryableModalExtractError(e: unknown): boolean {
  if (e instanceof Error) {
    if (e.name === "AbortError" || e.name === "TimeoutError") return true;
    if (e.message.includes("timed out after")) return true;
  }
  return false;
}

/** Headers for Modal web endpoints (proxy auth when token id is set). */
export function modalWebAuthHeaders(env: NodeJS.ProcessEnv): Record<string, string> {
  const secret = env.MODAL_TOKEN_SECRET?.trim();
  if (!secret) return {};
  const id = env.MODAL_TOKEN_ID?.trim();
  if (id) {
    return {
      Authorization: `Bearer ${id}.${secret}`,
      "Modal-Key": id,
      "Modal-Secret": secret,
    };
  }
  return { Authorization: `Bearer ${secret}` };
}

function resolveRedirectUrl(location: string, requestUrl: string): string {
  try {
    return new URL(location, requestUrl).toString();
  } catch {
    return location;
  }
}

/**
 * POST JSON to a Modal `@modal.fastapi_endpoint` URL.
 * Follows Modal 303 "result URL" redirects (POST → GET per HTTP), up to 20 hops.
 */
export interface PostModalWebJsonOptions {
  /** Total wall-clock budget across redirect hops (ms). */
  timeoutMs?: number;
}

export async function postModalWebJson<TPayload extends object>(
  url: string,
  payload: TPayload,
  env: NodeJS.ProcessEnv,
  options: PostModalWebJsonOptions = {},
): Promise<Response> {
  const auth = modalWebAuthHeaders(env);
  const body = JSON.stringify(payload);
  const jsonHeaders = { ...auth, "Content-Type": "application/json" };

  const timeoutMs = options.timeoutMs ?? resolveModalExtractTimeoutMs(env);
  const deadline = Date.now() + timeoutMs;

  let currentUrl = url;
  let method: "POST" | "GET" = "POST";
  let requestBody: string | undefined = body;

  for (let hop = 0; hop <= MODAL_MAX_REDIRECTS; hop += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new Error(`Modal web POST timed out after ${timeoutMs}ms`);
    }
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), remainingMs);
    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method,
        headers: method === "POST" ? jsonHeaders : auth,
        body: method === "POST" ? requestBody : undefined,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (e) {
      if (controller.signal.aborted) {
        throw new Error(`Modal web POST timed out after ${timeoutMs}ms`);
      }
      throw e;
    } finally {
      clearTimeout(abortTimer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location || hop >= MODAL_MAX_REDIRECTS) {
        return res;
      }
      currentUrl = resolveRedirectUrl(location, currentUrl);
      if (res.status === 307 || res.status === 308) {
        method = "POST";
        requestBody = body;
      } else {
        method = "GET";
        requestBody = undefined;
      }
      continue;
    }

    return res;
  }

  throw new Error("Modal web POST exceeded redirect limit");
}

/**
 * 48 kHz mono WAV via Modal ffmpeg when Vercel prepare has no local ffmpeg.
 * Used before xAI STT for H.264-in-WebM smoke voiceovers.
 */
export interface ExtractAudioViaModalOptions {
  /** Trusted HTTPS blob URL; Modal fetches instead of a large base64 POST body. */
  inputUrl?: string;
}

export async function extractAudioViaModal(
  inputBytes: Buffer,
  filename: string,
  takeId: string,
  env: NodeJS.ProcessEnv,
  options: ExtractAudioViaModalOptions = {},
): Promise<ModalAudioExtractResult> {
  const base = resolveModalExtractWebUrl(env);
  if (!env.MODAL_TOKEN_SECRET?.trim() || !base) {
    return { ok: false, error: "Modal extract not configured" };
  }

  const inputUrl = options.inputUrl?.trim();
  /** POST body cap — prefer Vercel prefetch + base64 for studio voice blobs under this size. */
  const MODAL_EXTRACT_INLINE_B64_MAX = 12 * 1024 * 1024;
  const useInputUrl = Boolean(
    inputUrl?.startsWith("https://") &&
      (!inputBytes.length || inputBytes.length > MODAL_EXTRACT_INLINE_B64_MAX),
  );
  if (!useInputUrl && !inputBytes.length) {
    return { ok: false, error: "Modal extract missing input bytes or inputUrl" };
  }

  const totalBudgetMs = resolveModalExtractTotalBudgetMs(env);
  const perAttemptCapMs = resolveModalExtractTimeoutMs(env);
  const maxAttempts = 1 + resolveModalExtractRetryCount(env);
  const deadline = Date.now() + totalBudgetMs;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 1_000) {
      return {
        ok: false,
        error: `Modal extract timed out after ${totalBudgetMs}ms`,
      };
    }
    const attemptTimeoutMs = Math.min(perAttemptCapMs, remainingMs);

    const jobId = `stt_${takeId}_${Date.now()}_a${attempt}`;
    const payload: Record<string, string> = {
      jobId,
      filename,
      takeId,
    };
    if (useInputUrl && inputUrl) {
      payload.inputUrl = inputUrl;
    } else {
      payload.inputB64 = inputBytes.toString("base64");
    }

    try {
      const res = await postModalWebJson(base, payload, env, {
        timeoutMs: attemptTimeoutMs,
      });
      return await parseModalExtractResponse(res);
    } catch (e) {
      const retryable = isRetryableModalExtractError(e);
      const message =
        e instanceof Error ? e.message : "Modal extract request failed";
      if (!retryable || attempt >= maxAttempts - 1) {
        return {
          ok: false,
          error: retryable
            ? `Modal extract timed out after ${totalBudgetMs}ms`
            : message,
        };
      }
    }
  }

  return { ok: false, error: "Modal extract failed after retries" };
}

async function parseModalExtractResponse(
  res: Response,
): Promise<ModalAudioExtractResult> {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      error: `Modal extract HTTP ${res.status}${text ? ` ${text.slice(0, 200)}` : ""}`,
    };
  }

  let body: {
    status?: string;
    wavB64?: string;
    error?: string;
    quietStretches?: number[][];
    noiseProfileWindow?: number[];
  };
  try {
    body = (await res.json()) as typeof body;
  } catch {
    return { ok: false, error: "Modal extract response was not JSON" };
  }
  if (body.status !== "ready" || !body.wavB64) {
    return {
      ok: false,
      error: body.error ?? `Modal extract status=${body.status ?? "unknown"}`,
    };
  }
  const quietStretches = parseStretchPairs(body.quietStretches);
  const noiseProfileWindow = parseStretchPair(body.noiseProfileWindow);
  return {
    ok: true,
    wavBytes: Buffer.from(body.wavB64, "base64"),
    quietStretches,
    noiseProfileWindow,
  };
}

function parseStretchPairs(raw?: number[][]): Array<[number, number]> | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const out: Array<[number, number]> = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const a = Number(row[0]);
    const b = Number(row[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) out.push([a, b]);
  }
  return out.length ? out : undefined;
}

function parseStretchPair(
  raw?: number[],
): [number, number] | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined;
  const a = Number(raw[0]);
  const b = Number(raw[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
  return [a, b];
}