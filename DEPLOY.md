# Deploying Soshl on Vercel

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
| Session / users | None (client stub) | **Vercel Postgres** tables `users`, `sessions` |
| Job metadata | None | Postgres `projects`, `generation_runs` |
| Vectors | In-memory pseudo-vectors in `@cntnt/pipeline` | **pgvector** extension on Vercel Postgres |
| Uploaded files | Browser-only read | Vercel Blob + checksum in Postgres |

### Postgres bootstrap (when wiring persistence)

1. Add Vercel Postgres integration; copy `POSTGRES_URL` secrets.
2. Enable `pgvector` and create tables per `plans/cntnt-harness.plan.md` data model (trim to MVP entities).
3. Move generate orchestration from the SPA to `api/generate.ts`, storing chunks and embeddings after ingest.

Until then, `/generate` in the SPA runs the pipeline stub locally for demos; `POST /api/generate` returns `501`.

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
3. Set `BLOB_READ_WRITE_TOKEN` for recipe/MP4 persistence.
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