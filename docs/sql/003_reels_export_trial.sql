-- Mirror of scripts/postgres/003_reels_export_trial.sql

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS free_watermarked_export_used_at TIMESTAMPTZ;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS free_watermarked_export_job_id TEXT;

ALTER TABLE credit_wallets
  ADD COLUMN IF NOT EXISTS balance_reels INT;