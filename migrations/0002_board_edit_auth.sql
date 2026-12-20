-- Adds edit-token ownership and update timestamps to existing boards.
-- Existing rows keep a NULL edit_token_hash so they remain readable but cannot
-- be overwritten. The Pages Functions also add these columns at runtime if a
-- request arrives before this migration is applied.
--
-- SQLite ADD COLUMN is not idempotent. If a column already exists, skip that
-- ALTER TABLE statement and still run the UPDATE.

ALTER TABLE boards ADD COLUMN edit_token_hash TEXT;
ALTER TABLE boards ADD COLUMN updated_at TEXT;

UPDATE boards
SET updated_at = created_at
WHERE updated_at IS NULL OR updated_at = '';
