-- Credits billing: wallets, ledger, Stripe customer mapping.
-- Run after scripts/postgres/001_agent_api.sql.

CREATE TABLE IF NOT EXISTS credit_wallets (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  balance_credits INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  delta_credits INT NOT NULL,
  balance_after INT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN (
    'purchase', 'grant', 'spend', 'refund', 'adjustment'
  )),
  idempotency_key TEXT NOT NULL UNIQUE,
  usage_event_id TEXT REFERENCES usage_events (id),
  stripe_checkout_session_id TEXT,
  stripe_payment_intent_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS credit_ledger_user_created_idx
  ON credit_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS stripe_customers (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  stripe_customer_id TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE usage_events
  ADD COLUMN IF NOT EXISTS credits_charged INT NOT NULL DEFAULT 0;