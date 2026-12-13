# Billing and credits (R33L)

R33L accounts use **credit wallets** in Neon Postgres. Every balance change is recorded in an append-only **credit ledger**. Stripe top-ups and subscriptions grant credits; billable AI work spends them. See `docs/agent-api.md` for Neon setup.

**Schema:** run `scripts/postgres/001_agent_api.sql`, then `scripts/postgres/002_credits_billing.sql`.

## How credits work

- **One balance per account** (v1). Subscription and purchased grants are separate *kinds* in the ledger; expiry is stored in ledger `metadata` (`expiresAt`). Spending uses FIFO by expiry in a later release; v1 stores the metadata only.
- **Debit on success:** `POST /api/generate` pre-checks balance, then spends after a successful run; failed generations do not charge.
- **No signup bonus** at launch: new wallets start at 0 unless you purchase or subscribe.
- **Billing admins:** comma-separated `BILLING_ADMIN_EMAILS` skip spend checks in production tooling (still logged).

## Credit menu (Studio)

| Action | Credits |
|--------|---------|
| Caption + recipe (Grok) | 12 |
| Reel render (Modal, up to 12s) | 35 |
| Bundle: caption + render in the same session | 40 (save 7 vs separate) |

Token-based runs use the hybrid formula in `creditsForUsage` when xAI returns token counts; otherwise the **12** studio menu price applies.

## SKUs (locked 13 Dec 2026)

| SKU | Price (USD) | Credits |
|-----|-------------|---------|
| Top-up Mini | $5 | 100 |
| Top-up Boost | $15 | 350 |
| Starter (monthly) | $19/mo | 380/mo |
| Plus (planned v1.1) | $49/mo | 1,100/mo |

**Rules (Higgsfield-style):** subscription credits do **not** roll over month to month; purchased top-ups **expire 12 months** after grant; public menu prices above are what users see in Studio.

Stripe checkout, webhooks, and in-app billing UI are not in the schema-only PR; they follow in later PRs.