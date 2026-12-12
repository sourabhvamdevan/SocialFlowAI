CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  business_details TEXT NOT NULL,
  topic TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  tone TEXT NOT NULL,
  platforms JSONB NOT NULL,
  caption TEXT NOT NULL,
  hashtags JSONB NOT NULL,
  cta TEXT NOT NULL,
  ai_provider TEXT NOT NULL,
  claim_validation JSONB NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approval_history (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS publish_jobs (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  provider_label TEXT NOT NULL,
  status TEXT NOT NULL,
  mode TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  simulate_failure BOOLEAN NOT NULL DEFAULT FALSE,
  external_post_id TEXT,
  last_error TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_history_post_id ON approval_history(post_id);
CREATE INDEX IF NOT EXISTS idx_publish_jobs_post_id ON publish_jobs(post_id);
CREATE INDEX IF NOT EXISTS idx_publish_jobs_status ON publish_jobs(status);
