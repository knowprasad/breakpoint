PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS learning_users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  track TEXT NOT NULL DEFAULT 'both' CHECK(track IN ('systems','mindset','both')),
  subscribed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS learning_progress (
  user_id TEXT NOT NULL REFERENCES learning_users(id), item_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('new','completed','later','skipped')),
  skip_reason TEXT, updated_at TEXT NOT NULL, PRIMARY KEY(user_id,item_id)
);
CREATE TABLE IF NOT EXISTS learning_login_tokens (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES learning_users(id), expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS learning_sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES learning_users(id), expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS learning_rate_limits (key TEXT PRIMARY KEY, bucket INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS learning_deliveries (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES learning_users(id), edition TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('sending','sent','failed','uncertain')), created_at TEXT NOT NULL,
  provider_id TEXT, UNIQUE(user_id,edition)
);
CREATE TABLE IF NOT EXISTS delivery_items (
  delivery_id TEXT NOT NULL REFERENCES learning_deliveries(id), item_id TEXT NOT NULL, PRIMARY KEY(delivery_id,item_id)
);
CREATE INDEX IF NOT EXISTS learning_sessions_expiry ON learning_sessions(expires_at);
CREATE INDEX IF NOT EXISTS learning_tokens_expiry ON learning_login_tokens(expires_at);
