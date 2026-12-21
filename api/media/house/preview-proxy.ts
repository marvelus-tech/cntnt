import type { VercelRequest, VercelResponse } from "@vercel/node";
import { isTrustedStudioBlobUrl } from "../../_lib/studioMediaBlob.js";
import { resolveMediaRenderPrincipal } from "../../_lib/mediaRenderBilling.js";
import {
  hasModalPreviewTranscode,
  transcodePreviewClipViaModal,
} from "../../_lib/modalClient.js";
import {
  consumeMarginDailyRoute,
  respondMarginDailyLimit,
} from "../../_lib/marginDailyRateLimit.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const principal = await resolveMediaRenderPrincipal(req, res);
  if (!principal) return;

  const daily = await consumeMarginDailyRoute(
    principal.userId,
    "preview_proxy",
    process.env,
  );
  if (!daily.allowed) {
    respondMarginDailyLimit(res, daily, "preview proxy");
    return;
  }

  if (!hasModalPreviewTranscode(process.env)) {
    res.status(503).json({
      error: "Preview proxy is not configured (Modal credentials or web URL missing).",
    });
    return;
  }

  const body = (req.body ?? {}) as {
    inputUrl?: string;
    filename?: string;
    maxSec?: number;
  };
  const inputUrl = typeof body.inputUrl === "string" ? body.inputUrl.trim() : "";
  if (!inputUrl.startsWith("https://") || !isTrustedStudioBlobUrl(inputUrl)) {
    res.status(400).json({ error: "inputUrl must be a trusted studio blob HTTPS URL" });
    return;
  }

  const filename =
    typeof body.filename === "string" && body.filename.trim() ?
      body.filename.trim()
    : "clip.mov";
  const maxSec =
    typeof body.maxSec === "number" && Number.isFinite(body.maxSec) ?
      body.maxSec
    : undefined;

  const result = await transcodePreviewClipViaModal(
    inputUrl,
    filename,
    process.env,
    {
      jobId: `studio_preview_${principal.userId.slice(0, 8)}_${Date.now()}`,
      maxSec,
    },
  );

  if (!result.ok || !result.previewMp4Url) {
    res.status(502).json({
      error: result.error ?? "Preview transcode failed",
    });
    return;
  }

  res.status(200).json({ previewMp4Url: result.previewMp4Url });
}