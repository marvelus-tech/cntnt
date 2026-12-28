import { resolveSessionCookie } from "./authSession.js";
import { hasPostgres, sql } from "./postgres.js";
import type { VercelRequest } from "@vercel/node";

const MAX_MESSAGE = 4000;
const MAX_PATH = 500;
const MAX_CATEGORY = 80;
const MAX_EMAIL = 320;

export interface FeedbackInput {
  message: string;
  pagePath: string;
  category?: string;
  rating?: number;
  email?: string;
}

export function parseFeedbackBody(body: unknown): FeedbackInput | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const message = typeof raw.message === "string" ? raw.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE) return null;
  const pagePath =
    typeof raw.pagePath === "string" ? raw.pagePath.trim().slice(0, MAX_PATH) : "";
  if (!pagePath || !pagePath.startsWith("/")) return null;
  let category: string | undefined;
  if (typeof raw.category === "string" && raw.category.trim()) {
    category = raw.category.trim().slice(0, MAX_CATEGORY);
  }
  let rating: number | undefined;
  if (typeof raw.rating === "number" && Number.isFinite(raw.rating)) {
    const r = Math.round(raw.rating);
    if (r >= 1 && r <= 5) rating = r;
  }
  let email: string | undefined;
  if (typeof raw.email === "string" && raw.email.includes("@")) {
    email = raw.email.trim().slice(0, MAX_EMAIL);
  }
  return { message, pagePath, category, rating, email };
}

export async function storeFeedback(
  input: FeedbackInput,
  req: VercelRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ id: string; stored: boolean }> {
  const session = await resolveSessionCookie(req, env);
  const userId = session?.userId ?? null;
  const email =
    input.email?.trim() ||
    session?.email?.trim() ||
    null;

  const id = crypto.randomUUID();

  if (hasPostgres(env)) {
    await sql`
      INSERT INTO user_feedback (
        id, user_id, email, page_path, category, rating, message
      ) VALUES (
        ${id},
        ${userId},
        ${email},
        ${input.pagePath},
        ${input.category ?? null},
        ${input.rating ?? null},
        ${input.message}
      )
    `;
    return { id, stored: true };
  }

  console.info("[feedback]", {
    id,
    userId,
    email,
    pagePath: input.pagePath,
    category: input.category ?? null,
    rating: input.rating ?? null,
    message: input.message.slice(0, 240),
  });
  return { id, stored: false };
}