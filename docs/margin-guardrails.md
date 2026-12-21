# Margin guardrails (PR3)

Server-side caps that protect Blob storage, Modal, and xAI spend.

## Blob retention

Vercel Cron calls `/api/cron/blob-cleanup` daily (set `CRON_SECRET` in production).

| Prefix | Retention |
| --- | --- |
| `studio-uploads/`, `media-uploads/`, `house-stt/`, `house-audio/` | 30 days (env: `MARGIN_BLOB_UPLOAD_RETENTION_DAYS`) |
| `media-preview/` | 7 days (env: `MARGIN_BLOB_PREVIEW_RETENTION_DAYS`) |
| `media-outputs/` | Not deleted by cron (finished exports; keep 90+ days for customers) |

## Daily Studio caps (per signed-in user, UTC day)

- `POST /api/media/house/prepare`: 30 (`MARGIN_PREPARE_DAILY_LIMIT`)
- `POST /api/media/house/preview-proxy`: 30 (`MARGIN_PREVIEW_PROXY_DAILY_LIMIT`)

## Export billing guards

- Same job, same source clips: up to 3 free re-exports within 24 hours.
- Source clip change: treated as a new export (credits or reels after PR1).
- One free watermarked MP4 per verified email (magic-link sign-in), up to 30s, plus a global daily safety cap (`MARGIN_FREE_WATERMARKED_DAILY_GLOBAL_CAP`).

## xAI models

Set explicit model IDs via `XAI_CHAT_MODEL` and `XAI_VISION_MODEL` (see `.env.example`).

## Modal

Redeploy `apps/render-worker` after merge when export watermark or worker code changes:

```bash
cd apps/render-worker && modal deploy modal_app.py
```

## Database

Applies `scripts/postgres/004_margin_guardrails.sql` after `003_reels_export_trial.sql` (PR1).