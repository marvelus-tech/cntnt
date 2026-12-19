# Golden fixture harness (Reel Phase 5)

Five ingest shapes used to lock probe, STT, cuts, and export QA:

| ID | File | Purpose |
|----|------|---------|
| `voice-opus-webm` | `fixtures/voice-opus-webm.webm` | Real-mic style Opus in WebM (lavfi-generated) |
| `voice-wav` | `fixtures/voice-48k-mono.wav` | 48 kHz mono WAV voice |
| `smoke-h264-webm` | `fixtures/smoke-h264-container.mkv` | H.264 Matroska smoke regression (WebM cannot mux H.264) |
| `rotated-hevc-iphone` | `fixtures/rotated-hevc-iphone.mov` + `rotated-hevc-iphone.ffprobe.json` | Rotation metadata case |
| `main-outro-pair` | `fixtures/voice-main-take.wav` + `voice-outro-take.wav` | Main + outro pairing |

## Regenerate fixtures

Requires **ffmpeg** on PATH:

```bash
node scripts/generate-golden-fixtures.mjs
```

This refreshes `fixtures/*` and `versions.lock.json`.

## Run tests

**Default CI / local** (no ffmpeg required):

```bash
npm run test:golden
```

Runs TypeScript QA unit tests in `@cntnt/pipeline` (`test/qa-gates.test.ts`, `test/golden-fixtures.test.ts`).

**Full integration** (ffmpeg, optional CI job):

```bash
RUN_GOLDEN=1 npm run test:golden
```

Or:

```bash
RUN_GOLDEN=1 node scripts/run-golden-qa.mjs
```

Set `RUN_GOLDEN=1` in a dedicated workflow job when Modal/ffmpeg are available.

Generated integration artifact `fixtures/golden-sample-portrait.mp4` is created only when `RUN_GOLDEN=1` (not committed).

## Version pins

Tool versions are recorded in `versions.lock.json` and copied into each run’s `recipe.pipelineRunManifest.toolVersions` at prepare time. Modal export QA appends `modalFfmpeg` after render when available.