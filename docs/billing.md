# Billing and credits (R33L)

Per-account **credit wallets**, usage metering on `POST /api/generate`, and **Stripe** top-ups are planned for launch. Postgres (Neon via Vercel Storage) is the system of record; see `docs/agent-api.md` for Neon setup and `scripts/postgres/001_agent_api.sql` for the current schema. Billing tables and enforcement land in follow-up PRs after the Neon driver migration.