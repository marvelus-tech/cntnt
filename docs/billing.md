# Billing and credits (R33L)

R33L accounts use **credit wallets** in Neon Postgres. Every balance change is recorded in an append-only **credit ledger**. Stripe top-ups grant credits; billable AI work spends them. See `docs/agent-api.md` for Neon setup.

**Schema:** run `scripts/postgres/001_agent_api.sql`, `002_credits_billing.sql`, `003_reels_export_trial.sql`, and `005_stripe_subscriptions.sql` (or `npm run db:migrate`).

## How credits work

- **One balance per account** (v1). Subscription and purchased grants are separate *kinds* in the ledger; expiry is stored in ledger `metadata` (`expiresAt`). Spending uses FIFO by expiry in a later release; v1 stores the metadata only.
- **Debit on success:** `POST /api/generate` pre-checks balance, then spends after a successful run; failed generations do not charge.
- **Render debit on queue:** `POST /api/media/jobs/{id}/render` pre-checks balance, then spends **35 credits** (`MEDIA_RENDER_CREDITS`) when the job is accepted for Modal (before the worker runs), so renders cannot start without payment. `POST /api/media/jobs` also requires sign-in and the same balance pre-check so draft jobs are not created on empty wallets. Spend idempotency keys include the job id, render scope (full vs partial sections), and the job `updatedAt` snapshot at billing time.
- **No signup bonus** at launch: new wallets start at 0 unless you purchase or subscribe.
- **Billing admins:** comma-separated `BILLING_ADMIN_EMAILS` skip spend checks in production tooling (still logged).

## Credit menu (Studio)

| Action | Credits |
|--------|---------|
| Caption + recipe (Grok) | 12 |
| Reel render (Modal, up to 12s) | 35 |
| Bundle: caption + render in the same session | 40 (save 7 vs separate) |

Token-based runs use the hybrid formula in `creditsForUsage` when xAI returns token counts; otherwise the **12** studio menu price applies.

## Hybrid packs (R33L, Dec 2026)

Wallets still store **credits** internally (`35` credits = 1 reel band). Packs grant reels via `creditsForReels` in `api/_lib/reels.ts`. Catalog source of truth: `api/_lib/billingCatalog.ts`.

| SKU | Price (USD) | Reels (clean) | Max length | Checkout |
|-----|-------------|---------------|------------|----------|
| Free | $0 | 1 watermarked trial export | 30s | N/A |
| `reel_pack` | $5 | 5 | 30s | Payment → `STRIPE_PRICE_REEL_PACK` |
| `creator_pack` | $12 | 15 | 60s | Payment → `STRIPE_PRICE_CREATOR_PACK` |
| `creator_monthly` | $19/mo | 25/mo | 60s | Subscription → `STRIPE_PRICE_CREATOR_MONTHLY` |
| `creator_topup` | $6 | 10 | 60s | Payment (active `creator_monthly` only) → `STRIPE_PRICE_CREATOR_TOPUP` |

**Legacy SKUs** (`topup_mini`, `topup_boost`) still fulfill via webhook; grants use fixed credit constants in `api/_lib/credits.ts`.

**Stripe Price IDs:** set `STRIPE_PRICE_*` in Vercel. If a price env var is missing, Checkout uses inline `price_data` from the catalog (same USD amounts).

**Rules:** subscription grants on each paid `invoice.paid`; purchased packs **expire 12 months** after grant (`purchasedTopupMetadata`). Subscription reel grants use `subscriptionGrantMetadata(periodEnd)`.

## Environment variables

| Variable | Purpose |
|----------|---------|
| `STRIPE_SECRET_KEY` | Server-side Stripe SDK (`sk_test_…` or live) |
| `STRIPE_WEBHOOK_SECRET` | Verifies `POST /api/billing/webhook` (`whsec_…`) |
| `STRIPE_PRICE_REEL_PACK` | $5 Reel Pack (optional; `price_data` fallback) |
| `STRIPE_PRICE_CREATOR_PACK` | $12 Creator Pack |
| `STRIPE_PRICE_CREATOR_MONTHLY` | $19/mo Creator Monthly subscription |
| `STRIPE_PRICE_CREATOR_TOPUP` | $6 subscriber top-up |
| `STRIPE_PRICE_TOPUP_MINI` | Legacy $5 / 100 credits |
| `STRIPE_PRICE_TOPUP_BOOST` | Legacy $15 / 350 credits |
| `APP_URL` | Checkout success/cancel redirects to `{APP_URL}/settings/billing` |
| `POSTGRES_URL` | Wallets + ledger (required for billing routes) |

Copy from `.env.example`. Owner setup steps: `DEPLOY.md` (Stripe test mode).

## Creating test Products and Prices

1. Stripe Dashboard → **Test mode** → **Product catalog**.
2. Create **Top-up Mini** with a **One time** price **$5.00 USD**. Copy the **Price ID** (starts with `price_`).
3. Create **Top-up Boost** with **$15.00 USD** one-time. Copy its Price ID.
4. You do **not** need separate Products for webhook logic: Checkout sessions carry `metadata.sku` (`topup_mini` or `topup_boost`). Price IDs only need to match the dollar amounts you sell; credit grants always use the locked constants in code.

## HTTP API (session cookie auth)

All billing routes expect the same `cntnt_session` cookie as `/api/auth/session`.

### `POST /api/billing/checkout`

Body:

```json
{ "sku": "reel_pack" }
```

Allowed `sku`: `reel_pack`, `creator_pack`, `creator_monthly`, `creator_topup`, plus legacy `topup_mini`, `topup_boost`. `creator_topup` returns `403` with `creator_monthly_required` when the user has no active Creator Monthly subscription.

Response `200`:

```json
{ "url": "https://checkout.stripe.com/...", "sessionId": "cs_..." }
```

Creates Stripe Checkout **payment** mode with `client_reference_id` = signed-in `userId` and metadata `{ userId, sku }`.

### `GET /api/billing/balance`

Response `200`:

```json
{
  "balance": 100,
  "billingAdmin": false,
  "ledger": [
    {
      "id": "cred_…",
      "deltaCredits": 100,
      "balanceAfter": 100,
      "kind": "purchase",
      "metadata": { "sku": "topup_mini", "grantScope": "purchased", "expiresAt": "…" },
      "createdAt": "2026-12-13T…"
    }
  ]
}
```

Returns up to 20 recent ledger rows, newest first.

### `POST /api/billing/webhook`

Dedicated handler `api/billing/webhook.ts` (Web `Request` / `fetch` handler, raw body via `request.arrayBuffer()`). Standalone Vercel `/api` functions do not apply Next.js `bodyParser: false`; balance and checkout still rewrite to `/api/auth/billing-*` on the Hobby function cap.

- **No session auth.** Raw body + `Stripe-Signature` header.
- Configure `STRIPE_WEBHOOK_SECRET` from the Stripe endpoint or Stripe CLI (`stripe listen`).
- Handles `checkout.session.completed` when `payment_status` is `paid` (one-time packs and legacy top-ups).
- Handles `invoice.paid` for Creator Monthly renewal grants (idempotency `stripe:invoice:{invoice.id}`).
- Handles `customer.subscription.updated` / `deleted` to sync `stripe_subscriptions` (required for top-up gating).
- Checkout idempotency: `stripe:checkout:{session.id}`; grants include ledger `metadata.reelsGranted` for hybrid SKUs.
- Returns `200` `{ "received": true }` on success.

## In-app billing UI

Route **`/settings/billing`** (registered in `apps/web/src/routes.tsx`):

- Shows reel balance and hybrid pack cards from `GET /api/billing/balance` (includes `catalog`, `creatorMonthlyActive`)
- Checkout for each pack → `POST /api/billing/checkout` → Stripe redirect
- Free tier callout, credit menu table, and recent ledger activity labeled in reels where applicable
- Header chip: signed-in users see reel balance when loaded