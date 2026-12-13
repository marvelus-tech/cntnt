# R33L Agent API (slice 1)

Platform-owned model keys only. You never send xAI or video provider keys. Authenticate with a **R33L personal API key** or your normal web session.

## Authentication

| Method | Header / cookie | When |
|--------|-----------------|------|
| Web session | `cntnt_session` HttpOnly cookie | Browser app after magic link |
| API key | `Authorization: Bearer soshl_…` | Scripts, agents, CI |

New keys use the `soshl_` prefix. Existing `cntnt_…` keys remain valid until revoked.

API keys are created while signed in:

- `POST /api/auth/keys` — body `{ "name": "my-agent" }` → returns `secret` **once**
- `GET /api/auth/keys` — list `id`, `keyPrefix`, `name` (no secrets)
- `DELETE /api/auth/keys/:id` — revoke

Requires `POSTGRES_URL` on the deployment. Without Postgres, the web app still works with cookies; key CRUD and bearer auth return `503`.

## Generate caption + recipe

`POST /api/generate`

Requires session cookie **or** Bearer API key.

```json
{
  "stylePack": { "...": "same Shape as web app StylePack" },
  "brief": { "angle": "launch", "audience": "founders" },
  "documents": [
    { "name": "notes.txt", "text": "Your source material…" }
  ],
  "modes": ["caption", "recipe"]
}
```

Example with curl:

```bash
curl -sS -X POST "$APP_URL/api/generate" \
  -H "Authorization: Bearer soshl_YOUR_SECRET" \
  -H "Content-Type: application/json" \
  -d @payload.json
```

Response includes `runId`, `caption`, optional `recipe`, `model`, `stub`, and `usage`:

```json
{
  "usage": { "inputTokens": 1200, "outputTokens": 180, "latencyMs": 3400 }
}
```

Token usage is logged per user in Postgres when `POSTGRES_URL` is set.

## Errors

- `401` — missing or invalid auth
- `503` — API key path but Postgres not configured
- xAI failures may mention [console.x.ai](https://console.x.ai) for platform operators, not end users supplying keys

## Database bootstrap

1. Vercel project → **Storage** → **Connect Database** → **Neon** (Marketplace). Link Production (and Preview if desired).
2. In **Environment Variables**, ensure **`POSTGRES_URL`** is set to the **pooled** connection string (copy from the Neon integration if Vercel only added `DATABASE_URL`).
3. Run `scripts/postgres/001_agent_api.sql` in the Neon SQL editor, or:  
   `psql "$POSTGRES_URL_NON_POOLING" -f scripts/postgres/001_agent_api.sql`
4. Redeploy. Signed-in `GET /api/auth/keys` should return `200` (not `503`).

Neon replaces deprecated Vercel Postgres; the app uses `@neondatabase/serverless` with `POSTGRES_URL`.