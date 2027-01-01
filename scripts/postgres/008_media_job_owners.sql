-- Server-side ownership for media render jobs (account deletion and abuse prevention).

CREATE TABLE IF NOT EXISTS media_job_owners (
  job_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS media_job_owners_user_id_idx
  ON media_job_owners (user_id);