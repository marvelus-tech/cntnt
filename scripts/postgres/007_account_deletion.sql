-- Account deletion: block recreation and in-flight work during purge.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS deletion_in_progress_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS deleted_account_registry (
  user_id TEXT PRIMARY KEY,
  email_normalized TEXT NOT NULL UNIQUE,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS deleted_account_registry_email_idx
  ON deleted_account_registry (email_normalized);