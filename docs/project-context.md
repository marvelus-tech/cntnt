# Soshl project context (repo: marvelus-tech/cntnt)

See also the Cursor Project store copy for harness milestones.

## Goals

1. Instagram caption MVP with RAG-style grounding from uploads.
2. **Short-form video pipeline:** structured `EditRecipe`, house-style reel project (`HouseReelProject`), in-browser Remotion preview, MP4 export via Modal worker. See [reel-house-reference.md](./reel-house-reference.md) and [soshl-house-style-reel-spec.md](./soshl-house-style-reel-spec.md).
3. Grok (xAI) for captions and recipe JSON when `XAI_API_KEY` is set.

## Non-goals

- Direct posting to social APIs (export/copy/download only).
- Full multi-tenant billing/workspaces in v1.
- Generative V2V outfit swap (Phase C optional).

## Media pipeline packages

| Package | Role |
| --- | --- |
| `@cntnt/edit-recipe` | Zod schema + golden fixtures |
| `@cntnt/remotion-templates` | Hook, typewriter, caption compositions |
| `@cntnt/render-core` | FFmpeg audio graphs, mask contract, render plan |
| `apps/render-worker` | Modal FFmpeg + optional rembg |

Vercel orchestrates jobs; it does not run FFmpeg renders.