# Soshl house style (default reel spec)

Canonical pipeline reference: [reel-house-reference.md](./reel-house-reference.md) (full build prompt, ffmpeg/Pillow reference reel). Product vision: [project-context.md](./project-context.md).

## Product rules

- Draft then approve only; never auto-publish.
- Creator footage only (no stock unless requested).
- On-screen text uses the creator's words from voice; no invented claims.
- Cut points from **energy detection**; Whisper for words and caption timing (not cut points).
- Phrase reordering requires creator review; the app must not auto-reorder without approval.

## Default visual style (House)

| Token | Value |
|-------|--------|
| Main type | Inter Black 900, uppercase punch words |
| Contrast type | Instrument Serif Italic, lowercase connectors |
| Text | Cream `#EFEAD8` |
| Accent | Lime `(200, 245, 90)` on punch words and highlights |
| Ink | `(16, 17, 14)` optional caption boxes |
| Frame | 1080×1920, 30 fps |
| Finish | Vignette, top scrim, film grain |
| Captions | Word-by-word kinetic, 0.16s appear, mixed sizes 95–260px |
| End card | Logo, brand name, @handle; configurable hold |
| Audio target | −14 LUFS integrated; optional whoosh SFX toggle |
| B-roll grade | `eq=contrast=1.08:saturation=1.10:gamma=0.97` |
| Hook grade | Stronger eq + top scrim 0.5 (see reference §9.1) |

## Data model (code)

- TypeScript: `@cntnt/edit-recipe` → `HouseReelProject`, golden fixture `packages/edit-recipe/fixtures/house-reel-golden.json`
- Pipeline helpers: `@cntnt/pipeline` → ingest probe, transcribe hooks, `computeEnergyRegions`, `buildCutListFromPhrases`, `analyzeStyleFlavor`

## Studio UX alignment

1. Upload sources + brand kit  
2. Ingest / transcribe / analyse  
3. Review cut list (EDL) + storyboard  
4. Preview draft + contact sheet  
5. Revise sections, partial re-render (`hook` | `body` | `end`)  
6. Approve → master + chat + small exports  

## Out of scope (phase 1 PR)

- Full production RNNoise / `arnndn` chain (documented in reference §8; MVP uses existing `reel_hook_v1` / loudnorm path)
- Pixel-perfect Pillow renderer port (Remotion / Modal convergence only)

Updated 12 Dec 2026.