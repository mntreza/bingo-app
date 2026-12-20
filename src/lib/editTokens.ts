const TOKEN_MAP_KEY = 'prediction-bingo-edit-tokens'

function isToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Fa-f0-9]{32,128}$/.test(value)
}

function readMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(TOKEN_MAP_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const next: Record<string, string> = {}
    for (const [code, token] of Object.entries(parsed as Record<string, unknown>)) {
      if (isToken(token)) next[code.toUpperCase()] = token
    }
    return next
  } catch {
    return {}
  }
}

function writeMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(TOKEN_MAP_KEY, JSON.stringify(map))
  } catch {
    // Ignore quota / private-mode failures; save can still succeed for this session.
  }
}

export function getEditToken(code: string): string | null {
  const token = readMap()[code.trim().toUpperCase()]
  return token ?? null
}

export function setEditToken(code: string, token: string): void {
  if (!isToken(token)) return
  const map = readMap()
  map[code.trim().toUpperCase()] = token
  writeMap(map)
}
