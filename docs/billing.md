# Billing and credits (R33L)

R33L accounts use **credit wallets** in Neon Postgres. Every balance change is recorded in an append-only **credit ledger**. Stripe top-ups grant credits; billable AI work spends them. See `docs/agent-api.md` for Neon setup.

**Schema:** run `scripts/postgres/001_agent_api.sql`, then `scripts/postgres/002_credits_billing.sql`.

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

## SKUs (locked 13 Dec 2026)

| SKU | Price (USD) | Credits | Stripe |
|-----|-------------|---------|--------|
| `topup_mini` | $5 | 100 | One-time Checkout Price → `STRIPE_PRICE_TOPUP_MINI` |
| `topup_boost` | $15 | 350 | One-time Checkout Price → `STRIPE_PRICE_TOPUP_BOOST` |
| Starter (monthly) | $19/mo | 380/mo | **Follow-up:** Subscription + `invoice.paid` webhook |
| Plus (planned v1.1) | $49/mo | 1,100/mo | Not in v1 |

**Rules (Higgsfield-style):** subscription credits do **not** roll over month to month; purchased top-ups **expire 12 months** after grant (`purchasedTopupMetadata` on ledger rows); public menu prices above are what users see in Studio.

Grant amounts are defined in `api/_lib/credits.ts` (`TOPUP_MINI_CREDITS`, `TOPUP_BOOST_CREDITS`, `STARTER_MONTHLY_CREDITS`).

## Environment variables

| Variable | Purpose |
|----------|---------|
| `STRIPE_SECRET_KEY` | Server-side Stripe SDK (`sk_test_…` or live) |
| `STRIPE_WEBHOOK_SECRET` | Verifies `POST /api/billing/webhook` (`whsec_…`) |
| `STRIPE_PRICE_TOPUP_MINI` | Price ID for $5 / 100 credits |
| `STRIPE_PRICE_TOPUP_BOOST` | Price ID for $15 / 350 credits |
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
{ "sku": "topup_mini" }
```

Allowed `sku`: `topup_mini`, `topup_boost`.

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

Dedicated handler `api/billing/webhook.ts` (`bodyParser: false`, raw body via `raw-body`). Balance and checkout still rewrite to `/api/auth/billing-*` on the Hobby function cap; the webhook is separate so Stripe signature verification gets exact request bytes (optional catch-all auth lambdas did not honor `bodyParser: false` after the API bundle stub).

- **No session auth.** Raw body + `Stripe-Signature` header.
- Configure `STRIPE_WEBHOOK_SECRET` from the Stripe endpoint or Stripe CLI (`stripe listen`).
- Handles `checkout.session.completed` when `payment_status` is `paid`:
  - Idempotency key: `stripe:checkout:{session.id}`
  - `grantCredits` with `kind: purchase`, credits from `metadata.sku`, 12-month expiry metadata.
- Returns `200` `{ "received": true }` on success.

## In-app billing UI

Route **`/settings/billing`** (registered in `apps/web/src/routes.tsx`):

- Shows balance from `GET /api/billing/balance`
- Top-up buttons for `topup_mini` and `topup_boost` → `POST /api/billing/checkout` → Stripe redirect
- Credit menu table and recent ledger activity
- Header chip: signed-in users see `{n} credits` when balance loads

## Follow-up: Starter subscription

Planned next PR or phase:

- Stripe **Subscription** at $19/mo linked to `STRIPE_PRICE_STARTER_MONTHLY` (or equivalent).
- Webhook `invoice.paid` → `grantCredits` with `kind: grant`, `STARTER_MONTHLY_CREDITS` (380), `subscriptionGrantMetadata(periodEnd)`, idempotency per invoice ID.
- No rollover; separate from purchased top-up bucket in ledger metadata.