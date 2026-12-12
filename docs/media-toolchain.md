# Media toolchain

Short-form vertical video for Soshl: structured **EditRecipe** JSON, in-browser Remotion preview on Vercel, final MP4 on **Modal** with FFmpeg mux.

## Division of labour

| Layer | Runs on | Responsibility |
| --- | --- | --- |
| `apps/web` | Vercel (static + SPA) | Uploads, recipe preview (`@remotion/player`), job UI |
| `api/media/*` | Vercel Functions | Job CRUD, Blob URLs, trigger Modal |
| `apps/render-worker` | Modal | FFmpeg, Remotion headless render, optional rembg masks |
| `packages/edit-recipe` | Shared | Zod schema, `HouseReelProject`, validation, golden fixtures |
| `packages/remotion-templates` | Browser + Modal | React compositions (hook, typewriter, caption) |
| `packages/render-core` | Modal (Node) | Recipe → render props, audio filter graphs, mask pipeline |
| `packages/pipeline` | Vercel + client | Grok script → EditRecipe; `prepareHouseReel` ingest/transcribe/EDL |

House-style reels: see [reel-house-reference.md](./reel-house-reference.md).

**Prepare flow (phase 3):** Studio sends upload **names, mime types, and base64 bytes** for audio/video on `POST /api/media/house/prepare`. The pipeline probes media, runs **48 kHz mono extract** when `ffmpeg` is available (local dev or Modal `extract_audio_48k`), stores `extractWavUrl` on voice rows when Blob is configured, transcribes with **xAI** (`XAI_API_KEY`, multipart upload) when bytes are present, else a **deterministic stub** (no key or `vercel dev` without uploads). Naive **shot pairing** fills `houseProject.shots` when multiple clips are uploaded. Phrase approve/reorder edits persist via `POST /api/media/house/prepare` with `persistOnly: true` into the run recipe through `updateRun` (same route as prepare to stay within Vercel Hobby serverless function limits).

**Local transcribe stub:** Without `XAI_API_KEY`, or when prepare is called without inline audio bytes, transcription stays on the stub provider so CI and offline UI demos stay green.

`renderPreset: "soshl-house"` applies B-roll eq in `render-core` and Modal stub mux.

**Partial re-render (phase 4):** After a successful full export, POST `/api/media/jobs/:id/render` with `{ "renderSections": ["hook"] }` (or `body`, `end`). Segment time ranges come from `houseProject` hook/endCard and phrase spans via `resolveHouseSectionRanges`. Modal renders only the requested segments, reuses slices from the prior `outputMp4Url` when present, concat demuxes with `-c copy`, then remuxes audio. Studio exposes hook/body/end re-render buttons on the house review panel.

**Vision flavor (phase 4):** On prepare, when the user did not pass an explicit brand kit, the first reference still runs `analyzeStyleFlavor` (xAI vision when `XAI_API_KEY` and image bytes are present). Results land on `houseProject.styleFlavor`, `styleFlavorSource`, and `styleFlavorNotes` for a one-line Studio summary.

**Out of scope (phase 1):** full RNNoise `arnndn` production chain; pixel-perfect Pillow port.

Vercel **cannot** run FFmpeg or long Remotion renders (timeout, no native FFmpeg). All MP4 export goes through Modal.

## Pinned toolchain (Modal image)

Target versions documented for reproducibility. Run `ffmpeg -version` on the worker after deploy.

| Tool | Target |
| --- | --- |
| FFmpeg | 6.x (`libx264`, `aac`, `loudnorm`) |
| ffprobe | Bundled with FFmpeg |
| Node | 22.x (matches repo `engines`) |
| Chromium | Headless shell for Remotion |
| Python | 3.11+ when `rembg` mask tier is enabled |

Fonts: OFL sans under `apps/render-worker/assets/fonts/` (Inter or similar), registered via Remotion `loadFont`.

## Person mask (text behind subject)

| Tier | Implementation | Package |
| --- | --- | --- |
| v1 | rembg (U2Net) on keyframes + mask interpolation | `packages/render-core/mask` |
| v1.5+ | SAM2 / hosted segment API | Optional env adapters |

Output: alpha matte sequence or video URL referenced on `EditRecipe.maskTrack`.

## Audio

FFmpeg filter presets in `packages/render-core/filters/`:

- `reel_hook_v1`: highpass + light EQ + `loudnorm=I=-14:TP=-1:LRA=11`
- `soshl_house_voice_v1`: dual highpass (80 Hz) + `loudnorm` MVP for house reels (RNNoise `arnndn` later; see reference §8)
- `podcast_v1`: wider speech EQ profile

Recipe field: `audio.preset`.

## Secrets

See root `.env.example`: `XAI_API_KEY`, `MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `BLOB_READ_WRITE_TOKEN`, optional `REPLICATE_API_TOKEN`.

Without Modal/Blob secrets, job APIs return structured stubs (`501` / `local-mock`) so CI and local dev stay green.

## Local commands

```bash
npm run preview:recipe -- packages/edit-recipe/fixtures/karen-style.json
npm run test -w @cntnt/edit-recipe
cd apps/render-worker && modal deploy modal_app.py
```