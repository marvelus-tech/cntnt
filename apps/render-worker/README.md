# Soshl render worker (Modal)

Heavy MP4 render: FFmpeg mux, Remotion (Node), optional rembg masks.

## Deploy

```bash
pip install modal
modal token set   # once per machine
cd apps/render-worker
modal deploy modal_app.py
```

After deploy, set `MODAL_RENDER_WEB_URL` on Vercel to the `render_web` endpoint URL from Modal.

## Environment (Modal secret)

| Variable | Purpose |
| --- | --- |
| `RENDER_REMBG` | `1` enables rembg keyframe mask pass |

## Local

Modal functions do not run full GPU/FFmpeg stack locally without Modal CLI. Use `packages/render-core` unit tests and Vercel `POST /api/media/jobs/:id/render` local-mock when credentials are absent.