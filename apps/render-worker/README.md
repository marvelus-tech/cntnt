# R33L render worker (Modal)

Heavy MP4 render: FFmpeg mux, Remotion (Node), optional rembg masks.

## Deploy

```bash
pip install modal
modal token set   # once per machine
cd apps/render-worker
modal deploy modal_app.py
```

After deploy, set `MODAL_RENDER_WEB_URL` on Vercel to the `render_web` endpoint URL from Modal.

On the Modal app, create secrets matching Vercel Blob:

- `BLOB_READ_WRITE_TOKEN` (same token as Vercel)
- `BLOB_ACCESS` (`public` or `private`, must match the connected store)

Without these, `render_web` still returns `status: succeeded` but no `outputMp4Url`; Vercel falls back to the local-mock placeholder URL.

## Environment (Modal secret)

| Variable | Purpose |
| --- | --- |
| `RENDER_REMBG` | `1` enables rembg keyframe mask pass |

## Local

Modal functions do not run full GPU/FFmpeg stack locally without Modal CLI. Use `packages/render-core` unit tests and Vercel `POST /api/media/jobs/:id/render` local-mock when credentials are absent.