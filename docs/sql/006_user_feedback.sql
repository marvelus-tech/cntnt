-- In-app feedback from Studio, Billing, and marketing pages.
CREATE TABLE IF NOT EXISTS user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  email TEXT,
  page_path TEXT NOT NULL,
  category TEXT,
  rating SMALLINT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_feedback_created_at_idx
  ON user_feedback (created_at DESC);