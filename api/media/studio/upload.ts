import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { MAX_STUDIO_MEDIA_BYTES } from "@cntnt/pipeline/studioLimits";
import { blobAccess } from "../../_lib/blobAccess.js";
import { hasBlobToken } from "../../_lib/mediaJobs.js";
import { resolvePrincipal } from "../../_lib/resolvePrincipal.js";

const MEDIA_PREFIX = "studio-uploads/";

export function studioUploadPrefix(userId: string): string {
  return `${MEDIA_PREFIX}${userId}/`;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const env = process.env;
  if (!hasBlobToken(env)) {
    res.status(503).json({
      error: "Media upload storage is not configured on this deployment",
    });
    return;
  }

  const principal = await resolvePrincipal(req, env);
  if (!principal) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }

  if (req.method === "GET") {
    res.status(200).json({ prefix: studioUploadPrefix(principal.userId) });
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const body = (req.body ?? {}) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      token: env.BLOB_READ_WRITE_TOKEN,
      request: req,
      body,
      onBeforeGenerateToken: async (pathname) => {
        const requiredPrefix = studioUploadPrefix(principal.userId);
        if (!pathname.startsWith(requiredPrefix)) {
          throw new Error("Invalid upload path");
        }
        return {
          maximumSizeInBytes: MAX_STUDIO_MEDIA_BYTES,
          allowedContentTypes: [
            "video/*",
            "audio/*",
            "image/*",
            "application/octet-stream",
          ],
          addRandomSuffix: true,
          allowOverwrite: false,
          tokenPayload: JSON.stringify({ userId: principal.userId }),
          cacheControlMaxAge: 60 * 60 * 24 * 7,
          access: blobAccess(env),
        };
      },
    });

    res.status(200).json(jsonResponse);
  } catch (e) {
    res.status(400).json({
      error: e instanceof Error ? e.message : "Upload token failed",
    });
  }
}