# Soshl

Harness + SPA for on-brand Instagram captions and short-form **EditRecipe** video (Remotion preview, Modal MP4 render).

GitHub repo path remains `marvelus-tech/cntnt`; npm workspaces still use the `@cntnt/*` scope.

## Quick start

```bash
npm ci
npm run dev
npm test
```

Video preview: `npm run preview:recipe -- packages/edit-recipe/fixtures/karen-style.json` then open `/studio/video`.

Docs: `docs/media-toolchain.md`, `docs/edit-recipe-spec.md`, `DEPLOY.md`.

Turn source files and a short brief into **on-brand Instagram captions**. MVP is copy/export only (no auto-posting).

## Stack

- **Monorepo** (`npm` workspaces): `apps/web`, `packages/pipeline`
- **SPA:** Vite, React 19, React Router (explicit route table)
- **Deploy:** Vercel — see [DEPLOY.md](./DEPLOY.md)
- **Auth:** Magic-link email (API stubs + `/auth/callback` placeholder)
- **LLM:** Pipeline stub today; Grok (xAI) wired in a follow-up PR

## Quick start

```bash
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Use **Generate** to upload `.txt` / `.md` and run the in-browser pipeline stub.

Copy `.env.example` to `.env` for local API experiments (Vercel CLI):

```bash
npx vercel dev
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server (`@cntnt/web`) |
| `npm run build` | Build pipeline + SPA |
| `npm test` | Pipeline + web tests |
| `npm run lint` | ESLint in both packages |

## Project layout

```text
apps/web/           React SPA, style pack in public/
packages/pipeline/  Ingest → chunk → embed → retrieve → generate (stubs)
api/                Vercel serverless auth + generate stubs
```

## Agent context

See [llms.txt](./llms.txt) for a compact map for coding agents.

## License

TBD.