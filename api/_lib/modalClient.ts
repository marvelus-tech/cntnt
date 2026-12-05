/**
 * Trigger Modal render worker when credentials are present.
 * Falls back to local-mock completion in dev/CI.
 */
export async function triggerModalRender(
  jobId: string,
  recipeJson: string,
  env: NodeJS.ProcessEnv,
): Promise<{ ok: boolean; modalCallId?: string; stub?: boolean; hint?: string }> {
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
    throw new Error(`Modal trigger failed: ${res.status}`);
  }
  const body = (await res.json()) as { callId?: string };
  return { ok: true, modalCallId: body.callId ?? `modal_${jobId}` };
}

export async function mockRenderComplete(
  jobId: string,
): Promise<{ outputMp4Url: string }> {
  return {
    outputMp4Url: `https://example.com/mock/${jobId}.mp4`,
  };
}