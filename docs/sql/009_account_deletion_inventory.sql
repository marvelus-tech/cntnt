-- Persist blob purge inventory across deletion retries; drop email block list.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS deletion_inventory JSONB;

DROP TABLE IF EXISTS deleted_account_registry;