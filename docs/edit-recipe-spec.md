# EditRecipe specification

Versioned JSON describing a 9:16 short-form edit. Validated by `@cntnt/edit-recipe` (Zod). Every render job stores a copy alongside outputs.

## Top-level fields

| Field | Type | Notes |
| --- | --- | --- |
| `schemaVersion` | string | Semver-ish, e.g. `1.0.0` |
| `id` | string (optional) | Stable id for jobs |
| `title` | string (optional) | Studio label |
| `exportPreset` | enum | `instagram_reel_1080x1920` |
| `fps` | number | Default `30` |
| `durationSec` | number | Max 90 for v1 |
| `width` / `height` | number | 1080 × 1920 |
| `videoSource` | object | `url` + optional `inPointSec` |
| `textLayers` | array | Timed typography layers |
| `maskTrack` | object (optional) | Person matte for z-ordered text |
| `audio` | object | Preset + optional `sourceUrl` |
| `stylePackId` | string (optional) | Links style constraints |

## Text layer

```json
{
  "id": "hook-1",
  "composition": "HookTypography",
  "zIndex": 10,
  "startSec": 0,
  "endSec": 3,
  "behindSubject": false,
  "props": {
    "text": "Stop scrolling",
    "tiltDeg": -4,
    "color": "#F5F0E6",
    "fontSize": 96
  }
}
```

`composition` is one of: `HookTypography`, `TypewriterLine`, `BottomCaption`.

`behindSubject: true` requires `maskTrack` so render-core can split foreground/background text passes.

## Mask track (v1)

```json
{
  "mode": "rembg_keyframes",
  "keyframes": [
    { "timeSec": 0, "assetUrl": "blob://masks/frame-0.png" }
  ],
  "interpolate": true
}
```

Worker samples keyframes and interpolates alpha masks between times.

## Audio

```json
{
  "preset": "reel_hook_v1",
  "sourceUrl": "blob://uploads/voice.wav",
  "duckMusicDb": 6
}
```

## Golden fixtures

Under `packages/edit-recipe/fixtures/` for CI snapshot tests. Do not change without reviewing visual baselines.

## Schema source of truth

TypeScript exports in `packages/edit-recipe/src/schema.ts`. Run `parseEditRecipe()` before any render or preview.