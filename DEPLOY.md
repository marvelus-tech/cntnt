# Deploying R33L on Vercel

Primary target is **Vercel** (not Cloudflare). MVP UI is **Instagram captions only**; auth is **magic-link email**.

## Prerequisites

- Node.js 22+
- Vercel project linked to `marvelus-tech/cntnt`
- Secrets from `.env.example` added in Vercel **Environment Variables** (Production + Preview)

## Project settings

| Setting | Value |
| --- | --- |
| Framework Preset | Other |
| Root Directory | `.` (repository root) |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `apps/web/dist` |

`vercel.json` at the repo root sets the same defaults and SPA rewrites.

## Storage (v1 path)

The implementation plan referenced Cloudflare D1 + Vectorize. On Vercel, use:

| Concern | Scaffold (now) | Recommended v1 |
| --- | --- | --- |
| Session / users | Magic-link + `users` row on callback | **Neon Postgres** (`users`, sessions via cookie) |
| Job metadata | Run history in Blob | Postgres `projects`, `generation_runs` (later) |
| Vectors | In-memory pseudo-vectors in `@cntnt/pipeline` | **pgvector** on Neon (later) |
| Uploaded files | Vercel Blob | Blob + checksum in Postgres (later) |

### Neon Postgres (required for API keys, usage, launch billing)

Do **not** use legacy Vercel Postgres. Connect **Neon** via the Vercel Marketplace.

**Owner checklist (dashboard, ~15 min):**

1. Vercel → **cntnt** → **Storage** → **Connect Database** → **Neon**.
2. Link the database to **Production** (and **Preview** if you want staging API keys / usage).
3. **Environment variables** (Production + Preview as needed):

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `POSTGRES_URL` | **Yes** | Pooled connection string for serverless routes. If Neon only adds `DATABASE_URL`, duplicate its pooled value into `POSTGRES_URL`. |
   | `POSTGRES_URL_NON_POOLING` | Recommended | Direct connection for migrations / `psql`. |

4. Apply SQL migrations:
   - **Vercel Production builds** already run `node scripts/run-postgres-migrations.mjs` before `npm run build` (see root `vercel.json` `buildCommand`). Ensure `POSTGRES_URL` is set on the project so migrations apply on each deploy.
   - **Manual / local:** `npm run db:migrate` (runs every file under `scripts/postgres/` in order, including `007_account_deletion.sql`, `008_media_job_owners.sql`, `009_account_deletion_inventory.sql`).
   - Account deletion in Settings stays disabled (503 `phase: migration`) until `users.deletion_in_progress_at` and `users.deletion_inventory` exist. Sign-in and Studio work without those columns; only deletion waits on migrate.
5. Redeploy. Smoke: sign in → `GET /api/auth/keys` → `200`; run `POST /api/generate` → row in `usage_events`.

Local dev: copy `POSTGRES_URL` (and optional `POSTGRES_URL_NON_POOLING`) into `.env` from Vercel **Pull env** or Neon console.

### Stripe (test mode, credit top-ups)

1. [Stripe Dashboard](https://dashboard.stripe.com/test/products) → **Products** → create one-off prices (or two products):
   - **Top-up Mini**: $5.00 USD one-time → copy **Price ID** (`price_…`) → `STRIPE_PRICE_TOPUP_MINI`
   - **Top-up Boost**: $15.00 USD one-time → `STRIPE_PRICE_TOPUP_BOOST`
2. **Developers → API keys** → **Secret key** (`sk_test_…`) → `STRIPE_SECRET_KEY` (Production + Preview).
3. **Developers → Webhooks** → add endpoint `https://<your-domain>/api/billing/webhook` → events: `checkout.session.completed` → signing secret → `STRIPE_WEBHOOK_SECRET`.
4. Local webhook testing: `stripe listen --forward-to localhost:3000/api/billing/webhook` (Stripe CLI) and use the CLI signing secret in `.env`.
5. Redeploy. Smoke: sign in → `POST /api/billing/checkout` with `{ "sku": "topup_mini" }` → complete Checkout → `GET /api/billing/balance` shows +100 and a `purchase` ledger row.

Checkout success/cancel URLs land on `/settings/billing` (billing UI ships in a later PR). Starter subscription (`$19/mo`, 380 credits on `invoice.paid`) is documented as follow-up in `docs/billing.md`.

Full SKU rules and API shapes: `docs/billing.md`.

## Magic-link auth

Routes (Vercel serverless):

- `GET|POST /api/auth/magic-link` — request link (`POST { "email" }`)
- `GET /api/auth/callback` — token exchange (stub)
- SPA route `/auth/callback` — user-facing placeholder

### TODO checklist

1. Choose email provider (Resend, Postmark, SendGrid, or AgentMail).
2. Set `AUTH_EMAIL_FROM`, `AUTH_EMAIL_API_KEY`, `AUTH_SESSION_SECRET`, `APP_URL`.
3. Sign short-lived JWT or HMAC token in magic link; verify in `api/auth/callback`.
4. Set HttpOnly, Secure, SameSite=Lax session cookie; redirect to `/generate`.
5. Add rate limiting per IP / email on `magic-link`.

In **development**, `POST /api/auth/magic-link` returns `previewLink` in JSON when `AUTH_EMAIL_API_KEY` is unset (non-production). In **production**, configured `AUTH_EMAIL_API_KEY` + `AUTH_EMAIL_FROM` send the link via [Resend](https://resend.com) REST API (`api/_lib/magicLinkEmail.ts`).

**Do not use** `onboarding@resend.dev` (or any `@resend.dev` from address) in production: Resend only delivers those messages to the Resend account owner's email. Other recipients get API **403** and the app returns **502** `Could not send sign-in email`. Verify your sending domain in Resend and set `AUTH_EMAIL_FROM` to a verified mailbox (e.g. `R33L <auth@info.enpassant.cam>`). Production site URL: `APP_URL=https://r33l.si` (no trailing slash).

The Resend **inbox display name** always comes from `PRODUCT_DISPLAY_NAME` (`R33L`); `AUTH_EMAIL_FROM` only supplies the verified mailbox (plain `auth@your.domain` or `R33L <auth@your.domain>` are both fine).

## xAI Grok

1. Add `XAI_API_KEY` in Vercel (never `VITE_*`).
2. In `api/generate.ts`, call Grok with structured JSON for `instagram` output only.
3. Log `model`, latency, and token counts; do not log full prompts by default.
4. Configure fallback model via env when rate limited.

## Dropbox

1. Create Dropbox app; set redirect URI to `https://<your-domain>/api/oauth/dropbox/callback` (route TBD).
2. Store `DROPBOX_APP_KEY`, `DROPBOX_APP_SECRET`, `TOKEN_ENCRYPTION_KEY`.
3. Enable the UI chooser on `/generate` once OAuth is live.

## Media pipeline (Modal + Blob)

1. Deploy worker: `cd apps/render-worker && modal deploy modal_app.py`
2. Set `MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, and `MODAL_RENDER_WEB_URL` (from Modal dashboard).
3. Set `BLOB_READ_WRITE_TOKEN` for recipe/MP4 persistence on Vercel **and** the same token (plus matching `BLOB_ACCESS`) as Modal secrets so `render_web` can upload `media-outputs/{jobId}.mp4`.
4. API routes: `POST /api/media/jobs`, `GET /api/media/jobs/:id`, `POST /api/media/jobs/:id/render`.
5. Without Modal/Blob secrets, render route returns **501 local-mock** with a placeholder MP4 URL.

Preview locally: `npm run preview:recipe -- packages/edit-recipe/fixtures/karen-style.json` then open `/studio/video`.

## Studio voiceover (browser)

In-browser microphone capture on `/generate` uses `getUserMedia` and requires a **secure context**: production HTTPS, or `localhost` / `127.0.0.1` for local dev. Plain HTTP on a LAN IP will block the mic; use `vite` locally or upload audio files instead.

## Smoke test after deploy

1. Open `/` and `/generate` — static assets load.
2. Open `/studio/video` — Remotion player loads a golden fixture.
3. `GET /api/auth/magic-link` — JSON stub `ok: true`.
4. Upload a `.txt` file on `/generate` — stub Instagram card and recipe JSON on Video tab.
5. `npm test` and `npm run build` pass in CI.