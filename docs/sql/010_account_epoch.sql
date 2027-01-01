-- Per-account session generation: rebinding sessions after delete + re-sign-up.

ALTER TABLE users ADD COLUMN IF NOT EXISTS account_epoch TEXT;

UPDATE users
SET account_epoch = md5(random()::text || clock_timestamp()::text || id)
WHERE account_epoch IS NULL OR account_epoch = '';

-- Application code sets account_epoch on INSERT; optional default for ad-hoc SQL only.
ALTER TABLE users
  ALTER COLUMN account_epoch SET DEFAULT md5(random()::text || clock_timestamp()::text);

ALTER TABLE users
  ALTER COLUMN account_epoch SET NOT NULL;