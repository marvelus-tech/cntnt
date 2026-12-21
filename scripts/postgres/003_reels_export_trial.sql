-- Reel export trial + optional reel balance mirror (credits remain source of truth until PR2).

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS free_watermarked_export_used_at TIMESTAMPTZ;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS free_watermarked_export_job_id TEXT;

ALTER TABLE credit_wallets
  ADD COLUMN IF NOT EXISTS balance_reels INT;

COMMENT ON COLUMN credit_wallets.balance_reels IS
  'Cached reel balance; when NULL, derive from balance_credits / 35 on read.';