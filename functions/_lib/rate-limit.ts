import { RATE_WINDOW_MS } from './board'

interface RateLimitRow {
  count: number
  window_start: number
}

export async function enforceRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  now = Date.now(),
): Promise<boolean> {
  const existing = await db
    .prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<RateLimitRow>()

  if (!existing || now - existing.window_start >= RATE_WINDOW_MS) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, window_start)
         VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`,
      )
      .bind(key, now)
      .run()
    return true
  }

  if (existing.count >= limit) {
    return false
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run()
  return true
}
