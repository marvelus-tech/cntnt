-- Margin guardrails (PR3): daily route caps, job re-exports, free watermarked email gate.

CREATE TABLE IF NOT EXISTS margin_daily_counters (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  route_key TEXT NOT NULL,
  day_utc DATE NOT NULL,
  count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, route_key, day_utc)
);

CREATE TABLE IF NOT EXISTS margin_job_reexports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  source_fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS margin_job_reexports_lookup_idx
  ON margin_job_reexports (user_id, job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS margin_job_reexports_fingerprint_idx
  ON margin_job_reexports (user_id, job_id, source_fingerprint, created_at DESC);

CREATE TABLE IF NOT EXISTS margin_free_watermarked_emails (
  email_normalized TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  job_id TEXT,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS margin_global_daily_counters (
  counter_key TEXT NOT NULL,
  day_utc DATE NOT NULL,
  count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (counter_key, day_utc)
);