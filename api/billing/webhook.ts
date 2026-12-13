import { handleStripeWebhookRequest } from "../_lib/billingRoutes.js";

/**
 * Stripe webhook on the Web Request API so the body stays unparsed (Vercel standalone
 * /api functions do not honor Next.js `export const config.api.bodyParser`).
 */
export default {
  async fetch(request: Request): Promise<Response> {
    return handleStripeWebhookRequest(request);
  },
};