import type { VercelRequest } from "@vercel/node";
import getRawBody from "raw-body";

export async function readRawBody(req: VercelRequest): Promise<Buffer> {
  if (typeof req.body === "string") {
    return Buffer.from(req.body, "utf8");
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (req.body && typeof req.body === "object") {
    return Buffer.from(JSON.stringify(req.body), "utf8");
  }

  const chunks: Buffer[] = [];
  const readable = req as unknown as AsyncIterable<Buffer | string>;
  for await (const chunk of readable) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

/** Stripe signature verification requires exact raw bytes (never re-serialized JSON). */
export async function readStripeWebhookRawBody(
  req: VercelRequest,
): Promise<Buffer> {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    throw new Error(
      "Webhook body was parsed as JSON; enable bodyParser: false on the webhook route",
    );
  }
  if (typeof req.body === "string") {
    return Buffer.from(req.body, "utf8");
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }
  return getRawBody(req);
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  req: VercelRequest,
): Promise<T | null> {
  if (
    typeof req.body === "object" &&
    req.body !== null &&
    !Buffer.isBuffer(req.body) &&
    !Array.isArray(req.body)
  ) {
    return req.body as T;
  }
  const raw = await readRawBody(req);
  if (raw.length === 0) return null;
  try {
    const parsed = JSON.parse(raw.toString("utf8")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}