const CREATOR_TOKEN_KEY = 'prediction-bingo-creator-token'

function randomToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function getCreatorToken(): string {
  try {
    const existing = localStorage.getItem(CREATOR_TOKEN_KEY)
    if (existing && /^[A-Za-z0-9_-]{8,128}$/.test(existing)) {
      return existing
    }
    const next = randomToken()
    localStorage.setItem(CREATOR_TOKEN_KEY, next)
    return next
  } catch {
    return randomToken()
  }
}
