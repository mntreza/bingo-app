export const BOARD_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const BOARD_CODE_LENGTH = 8

const BOARD_CODE_PATTERN = new RegExp(`^[${BOARD_CODE_ALPHABET}]{${BOARD_CODE_LENGTH}}$`)

export function normalizeBoardCodeInput(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase()
}

export function isValidBoardCode(value: string): boolean {
  return BOARD_CODE_PATTERN.test(normalizeBoardCodeInput(value))
}

export function readBoardQuery(search = window.location.search): string | null {
  const raw = new URLSearchParams(search).get('board')
  if (raw === null) return null
  return normalizeBoardCodeInput(raw)
}

export function boardShareUrl(code: string, origin = window.location.origin): string {
  return `${origin}/?board=${normalizeBoardCodeInput(code)}`
}
