/** Resend REST API — no SDK dep. See https://resend.com/docs/api-reference/emails/send-email */

import { PRODUCT_DISPLAY_NAME } from "./brand.js";

const RESEND_API = "https://api.resend.com/emails";

/** Address from `AUTH_EMAIL_FROM` (`Name <a@b>` or plain `a@b`). */
export function authEmailAddressFromEnv(rawFrom: string): string {
  const trimmed = rawFrom.trim();
  const angle = trimmed.match(/^[^<]*<([^>]+)>$/);
  return (angle ? angle[1] : trimmed).trim();
}

/** Resend inbox display name always matches product brand; address stays on verified domain. */
export function magicLinkResendFrom(rawFrom: string): string {
  const email = authEmailAddressFromEnv(rawFrom);
  if (!email.includes("@")) return rawFrom.trim();
  return `${PRODUCT_DISPLAY_NAME} <${email}>`;
}

export type ResendSendResult =
  | { ok: true }
  | { ok: false; status: number; message?: string };

export async function sendMagicLinkViaResend(
  params: {
    to: string;
    link: string;
    from: string;
    apiKey: string;
    fetchFn?: typeof fetch;
  },
): Promise<ResendSendResult> {
  const fetchFn = params.fetchFn ?? fetch;
  const safeLink = params.link.replace(/"/g, "&quot;");
  const res = await fetchFn(RESEND_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: magicLinkResendFrom(params.from),
      to: [params.to],
      subject: `Your ${PRODUCT_DISPLAY_NAME} sign-in link`,
      html: [
        `<p>Click the link below to sign in to ${PRODUCT_DISPLAY_NAME}. It expires in 20 minutes.</p>`,
        `<p><a href="${safeLink}">Sign in</a></p>`,
        `<p style="color:#666;font-size:14px">If you did not request this, you can ignore this email.</p>`,
      ].join(""),
      text: `Sign in to ${PRODUCT_DISPLAY_NAME} (expires in 20 minutes):\n\n${params.link}\n`,
    }),
  });
  if (res.ok) return { ok: true };

  let message: string | undefined;
  try {
    const data = (await res.json()) as { message?: string };
    if (typeof data.message === "string") message = data.message;
  } catch {
    /* non-JSON error body */
  }
  return { ok: false, status: res.status, message };
}