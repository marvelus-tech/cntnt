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

  const res = await fetch(base, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.MODAL_TOKEN_SECRET}`,
    },
    body: JSON.stringify({ jobId, recipe: JSON.parse(recipeJson) }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Modal trigger failed: ${res.status}${text ? ` ${text.slice(0, 200)}` : ""}`,
    );
  }
  const body = (await res.json()) as {
    callId?: string;
    status?: string;
    outputMp4Url?: string | null;
    jobId?: string;
  };
  const modalCallId = body.callId ?? `modal_${jobId}`;
  if (body.status === "succeeded" && body.outputMp4Url) {
    return {
      ok: true,
      modalCallId,
      status: body.status,
      outputMp4Url: body.outputMp4Url,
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
  error?: string;
}

/** HTTPS endpoint for Modal `extract_audio_web` (see apps/render-worker/modal_app.py). */
export function resolveModalExtractWebUrl(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.MODAL_EXTRACT_WEB_URL?.trim();
  if (explicit) return explicit;
  const render = env.MODAL_RENDER_WEB_URL?.trim();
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

/**
 * 48 kHz mono WAV via Modal ffmpeg when Vercel prepare has no local ffmpeg.
 * Used before xAI STT for H.264-in-WebM smoke voiceovers.
 */
export async function extractAudioViaModal(
  inputBytes: Buffer,
  filename: string,
  takeId: string,
  env: NodeJS.ProcessEnv,
): Promise<ModalAudioExtractResult> {
  const base = resolveModalExtractWebUrl(env);
  if (!env.MODAL_TOKEN_SECRET?.trim() || !base) {
    return { ok: false, error: "Modal extract not configured" };
  }

  const jobId = `stt_${takeId}_${Date.now()}`;
  const res = await fetch(base, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.MODAL_TOKEN_SECRET}`,
    },
    body: JSON.stringify({
      jobId,
      inputB64: inputBytes.toString("base64"),
      filename,
      takeId,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      error: `Modal extract HTTP ${res.status}${text ? ` ${text.slice(0, 200)}` : ""}`,
    };
  }

  const body = (await res.json()) as {
    status?: string;
    wavB64?: string;
    error?: string;
  };
  if (body.status !== "ready" || !body.wavB64) {
    return {
      ok: false,
      error: body.error ?? `Modal extract status=${body.status ?? "unknown"}`,
    };
  }
  return { ok: true, wavBytes: Buffer.from(body.wavB64, "base64") };
}