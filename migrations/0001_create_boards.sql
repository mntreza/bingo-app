CREATE TABLE IF NOT EXISTS boards (
  code TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  grid_size INTEGER NOT NULL DEFAULT 5,
  free_center INTEGER NOT NULL DEFAULT 1,
  cells_json TEXT NOT NULL,
  checked_json TEXT NOT NULL,
  snapshot_hash TEXT NOT NULL,
  creator_token TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_boards_creator_snapshot ON boards (creator_token, snapshot_hash);
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
