# Media toolchain

Short-form vertical video for R33L: structured **EditRecipe** JSON, in-browser Remotion preview on Vercel, final MP4 on **Modal** with FFmpeg mux.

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

**House cut intelligence (phase 9):** `prepareHouseReel` builds phrases with **energy-primary** source in/out when 48 kHz mono WAV is available (`computeEnergyRegionsAdaptive`: 20 ms RMS, merged gaps, min length). Whisper words label display text and caption timing only; vo_pipeline-style filler/stammer rules and 0.35 s phrase splits apply. Each phrase may carry `cutHint` for Studio. Phrase order is never auto-reordered.

**Prepare flow (phase 3):** Studio sends upload **names, mime types, and base64 bytes** for audio/video on `POST /api/media/house/prepare`. The pipeline probes media, runs **48 kHz mono extract** when `ffmpeg` is on PATH (local dev), else **Modal `extract_audio_web`** when `MODAL_EXTRACT_WEB_URL` is set (Vercel prepare / ffmpeg-less), stores `extractWavUrl` on voice rows when Blob is configured, transcribes with **xAI** (`XAI_API_KEY`, multipart upload) when bytes are present, else a **deterministic stub** (no key or `vercel dev` without uploads). Naive **shot pairing** fills `houseProject.shots` when multiple clips are uploaded. Phrase approve/reorder edits persist via `POST /api/media/house/prepare` with `persistOnly: true` into the run recipe through `updateRun` (same route as prepare to stay within Vercel Hobby serverless function limits).

**Local transcribe stub:** Without `XAI_API_KEY`, or when prepare is called without inline audio bytes, transcription stays on the stub provider so CI and offline UI demos stay green.

`renderPreset: "soshl-house"` applies B-roll eq in `render-core` and Modal stub mux.

**Partial re-render (phase 4):** After a successful full export, POST `/api/media/jobs/:id/render` with `{ "renderSections": ["hook"] }` (or `body`, `end`). Segment time ranges come from `houseProject` hook/endCard and phrase spans via `resolveHouseSectionRanges`. Modal renders only the requested segments, reuses slices from the prior `outputMp4Url` when present, concat demuxes with `-c copy`, then remuxes audio. Studio exposes hook/body/end re-render buttons on the house review panel.

**Vision flavor (phase 4):** On prepare, when the user did not pass an explicit brand kit, the first reference still runs `analyzeStyleFlavor` (xAI vision when `XAI_API_KEY` and image bytes are present). Results land on `houseProject.styleFlavor`, `styleFlavorSource`, and `styleFlavorNotes` for a one-line Studio summary.

**House audio v2 (phase 5):** New prepares default to `audio.preset: soshl_house_voice_v2`. Stage 1 (reference §8.1) runs on **48 kHz mono extract** when `ffmpeg` exposes `arnndn` and RNNoise weights are on disk (`CNTNT_RNNOISE_MODELS_DIR`, default `/opt/cntnt/rnnoise-models` on Modal). Main vs outro take chains differ (`bd.rnnn` only vs `bd` + `sh.rnnn`). Final mux uses `loudnorm` + `alimiter` from `soshl_house_voice_v2.ffgraph`. Roll back with `SOSHL_HOUSE_AUDIO_PRESET=v1` (Vercel env or Modal secret).

**House audio stages 2–3 (phase 6):** Modal `process_house_voice_stages23` / HTTP `house_voice_stages23_web` run scipy LTAS tone match (main room cut + air rolloff; outro matched to main §8.2) then de-ess, **-20 LUFS** leveling, and ffmpeg `acompressor` §8.3 (`apps/render-worker/house_audio_dsp.py`). Disable with `HOUSE_AUDIO_STAGES_23=0` or v1 preset. Pass reports into `POST /api/media/house/prepare` as `audioReports` to store on `houseProject.sources.voice[].audioProcess`. Extract response includes `stages23Available`.

**House audio stages 4–5 (phase 7):** Modal `process_house_voice_assemble` / HTTP `house_voice_assemble_web` (`apps/render-worker/house_audio_assembly.py`) builds a room-tone bed from main-take quiet stretches (FFT resynth, overlap-add), places phrases with LEAD/TAIL raised-cosine fades, median LUFS trim per phrase (laugh/short exempt), then optional synthetic whoosh at phrase cut times. Disable with `HOUSE_AUDIO_STAGES_45=0` or v1 preset. Payload helpers live in `@cntnt/edit-recipe` (`buildHouseVoiceAssemblyPayload`). Pass the worker `audioAssembly` report into `POST /api/media/house/prepare` as `audioAssembly`. Studio toggles `whooshEnabled` on the house project (default on). Extract response includes `stages45Available` when deployed.

**House audio stage 6 (phase 8):** After stages 4–5 inside `house_voice_assemble_web`, Modal runs two-pass `loudnorm` at **I=-14, TP=-1.0, LRA=11** with `measured_*` on the second pass plus `alimiter` (`house_audio_master.py`). Optional `ebur128=peak=true` check is stored on the report (`ebur128PeakDb`, `ebur128Ok`). Disable with `HOUSE_AUDIO_STAGES_6=0` or v1 preset. The assemble response includes `audioReports` (main row with `stage6` and loudness fields) for `POST /api/media/house/prepare`. Mux still uses single-pass `soshl_house_voice_v2.ffgraph` when stage 6 did not run on the worker.

**Export ladder (phase 13):** `houseProject.exportProfile.tier` (`master` | `chat` | `small`) and top-level `houseExportTier` on the EditRecipe drive Modal/ffmpeg encode (master CRF 15 + AAC 256k, chat CRF 23 maxrate 9M with audio copy, small 2200k + AAC 128k per reference §12). `buildRenderPlan` emits `workerSectionKeys` (`hook`, `rest`, `end` where body maps to `rest`). Studio tier picker persists via `POST /api/media/house/prepare` (`exportTier`); render jobs accept `exportTier` on existing `POST /api/media/jobs/:id/render` (no new routes).

**Draft preview + contact sheet (phase 12):** `prepareHouseReel` and phrase/end-card persist attach `houseProject.contactSheet` (output-time samples: hook, shot cuts, caption punches, whoosh cuts, end card; tiles sized 270×480, 8 per row per reference §12) and `houseProject.draftPreview` (`engine: remotion` for in-browser `@remotion/player`, plus `modalJob` sample times for a future low-res worker pass). Studio renders placeholder tiles until a renderer exports `frameUrl` / `sheetImageUrl`; no fake preview MP4. Contact sheet clicks seek the draft player via `HouseReelReview`.

**Out of scope (phase 6):** phrase assembly / room tone bed (reference §8.4+); pixel-perfect Pillow port.

Vercel **cannot** run FFmpeg or long Remotion renders (timeout, no native FFmpeg). All MP4 export goes through Modal.

## Pinned toolchain (Modal image)

Target versions documented for reproducibility. Run `ffmpeg -version` on the worker after deploy.

| Tool | Target |
| --- | --- |
| FFmpeg | 6.x+ (`libx264`, `aac`, `loudnorm`, `arnndn`, `afftdn`, `alimiter`) |
| RNNoise weights | `bd.rnnn`, `sh.rnnn` under `/opt/cntnt/rnnoise-models` (see `apps/render-worker/rnnoise_models.json`) |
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
- `soshl_house_voice_v1`: dual highpass (80 Hz) + `loudnorm` MVP (rollback preset)
- `soshl_house_voice_v2`: stage-1 RNNoise on extract (`buildHouseVoiceStage1Filter` in `@cntnt/render-core`) + master `loudnorm`/`alimiter` on mux
- `podcast_v1`: wider speech EQ profile

Recipe field: `audio.preset`. Builders: `packages/render-core/src/houseAudio.ts`.

### RNNoise model provenance

| File | Source | SHA-256 |
| --- | --- | --- |
| `bd.rnnn` | [GregorR/rnnoise-models](https://github.com/GregorR/rnnoise-models) `beguiling-drafter-2018-08-30` | `ae3f7411e1e6a884f839a4a145c394408398f09854dbc1216ee02faafc98a17b` |
| `sh.rnnn` | same repo `somnolent-hogwash-2018-09-01` | `70bb6685eb0c2a1d18e2918dca3fbfbd39317010b1802eb1b6ea73a92f3fdec0` |

Modal image build downloads and verifies these URLs (pinned in `apps/render-worker/rnnoise_models.json`). Local dev without models or `arnndn` still prepares reels: extract skips stage 1 and recipes stay on v2 for mux; set `SOSHL_HOUSE_AUDIO_PRESET=v1` to force the MVP chain end-to-end.

## Secrets

See root `.env.example`: `XAI_API_KEY`, `MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `BLOB_READ_WRITE_TOKEN`, optional `REPLICATE_API_TOKEN`.

Without Modal/Blob secrets, job APIs return structured stubs (`501` / `local-mock`) so CI and local dev stay green.

## Local commands

```bash
npm run preview:recipe -- packages/edit-recipe/fixtures/karen-style.json
npm run test -w @cntnt/edit-recipe
cd apps/render-worker && modal deploy modal_app.py
```