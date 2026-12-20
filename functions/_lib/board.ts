export const BOARD_VERSION = 1
export const GRID_SIZE = 5
export const CELL_COUNT = 25
export const CENTER_INDEX = 12
export const CODE_LENGTH = 8
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const TITLE_MAX = 80
export const CELL_MAX = 80
export const CREATOR_TOKEN_MAX = 128
export const EDIT_TOKEN_BYTES = 32
export const EDIT_TOKEN_HEADER = 'X-Board-Edit-Token'
export const SAVE_LIMIT = 20
export const READ_LIMIT = 60
export const UPDATE_LIMIT = 40
export const RATE_WINDOW_MS = 10 * 60 * 1000
export const PERMISSION_DENIED = 'You do not have permission to update this board.'

const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`)

export interface NormalizedBoard {
  version: 1
  title: string
  gridSize: 5
  freeCenter: true
  cells: string[]
  checked: boolean[]
}

export interface BoardRow {
  code: string
  version: number
  title: string
  grid_size: number
  free_center: number
  cells_json: string
  checked_json: string
  snapshot_hash: string
  creator_token: string | null
  created_at: string
  edit_token_hash: string | null
  updated_at: string | null
}

export function sanitizeText(value: string, maxLength: number): string {
  let cleaned = ''
  for (const char of value) {
    const code = char.charCodeAt(0)
    if (code >= 32 && code !== 127) cleaned += char
  }
  return cleaned.trim().slice(0, maxLength)
}

export function normalizeBoardCode(raw: string): string | null {
  const code = raw.trim().toUpperCase()
  return CODE_PATTERN.test(code) ? code : null
}

export function generateBoardCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH)
  crypto.getRandomValues(bytes)
  let code = ''
  for (const byte of bytes) {
    code += CODE_ALPHABET[byte % CODE_ALPHABET.length]
  }
  return code
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseBooleanArray(value: unknown): boolean[] | null {
  if (!Array.isArray(value) || value.length !== CELL_COUNT) return null
  const checked: boolean[] = []
  for (const item of value) {
    if (typeof item !== 'boolean') return null
    checked.push(item)
  }
  checked[CENTER_INDEX] = true
  return checked
}

function parseCells(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length !== CELL_COUNT) return null
  const cells: string[] = []
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const item = value[index]
    if (typeof item !== 'string') return null
    cells.push(index === CENTER_INDEX ? '' : sanitizeText(item, CELL_MAX))
  }
  return cells
}

export function parseCreatorToken(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') {
    throw new Error('creatorToken must be a string.')
  }
  const token = sanitizeText(value, CREATOR_TOKEN_MAX)
  if (!token || token.length < 8 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('creatorToken is invalid.')
  }
  return token
}

export function parseSavePayload(raw: unknown): { board: NormalizedBoard; creatorToken: string | null } {
  if (!isRecord(raw)) {
    throw new Error('Payload must be a JSON object.')
  }

  if (raw.version !== BOARD_VERSION) {
    throw new Error('Unsupported board version.')
  }
  if (typeof raw.title !== 'string') {
    throw new Error('Title is required.')
  }
  if (raw.gridSize !== GRID_SIZE) {
    throw new Error('Only 5×5 boards can be saved.')
  }
  if (raw.freeCenter !== true) {
    throw new Error('Saved boards must keep the locked Golden Trophy center tile.')
  }

  const cells = parseCells(raw.cells)
  if (!cells) {
    throw new Error('A 5×5 board must include exactly 25 tiles.')
  }

  const predictionCount = cells.filter((_, index) => index !== CENTER_INDEX).length
  if (predictionCount !== 24) {
    throw new Error('A 5×5 board must include exactly 24 prediction tiles and 1 locked center tile.')
  }

  const checked = parseBooleanArray(raw.checked)
  if (!checked) {
    throw new Error('Checked statuses must be an array of 25 booleans.')
  }

  let creatorToken: string | null = null
  try {
    creatorToken = parseCreatorToken(raw.creatorToken)
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : 'creatorToken is invalid.')
  }

  return {
    board: {
      version: 1,
      title: sanitizeText(raw.title, TITLE_MAX),
      gridSize: 5,
      freeCenter: true,
      cells,
      checked,
    },
    creatorToken,
  }
}

export function canonicalSnapshot(board: NormalizedBoard): string {
  return JSON.stringify({
    version: board.version,
    title: board.title,
    gridSize: board.gridSize,
    freeCenter: board.freeCenter,
    cells: board.cells,
    checked: board.checked,
  })
}

export async function snapshotHash(board: NormalizedBoard): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalSnapshot(board))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function generateEditToken(): string {
  const bytes = new Uint8Array(EDIT_TOKEN_BYTES)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function hashEditToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let mismatch = 0
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return mismatch === 0
}

export function readEditToken(request: Request): string {
  return request.headers.get(EDIT_TOKEN_HEADER)?.trim() ?? ''
}

export function boardUpdatedAt(row: Pick<BoardRow, 'updated_at' | 'created_at'>): string {
  return row.updated_at && row.updated_at.trim() ? row.updated_at : row.created_at
}

export async function ensureBoardAuthColumns(db: D1Database): Promise<void> {
  const info = await db.prepare('PRAGMA table_info(boards)').all<{ name: string }>()
  const names = new Set((info.results ?? []).map((column) => column.name))

  if (!names.has('edit_token_hash')) {
    await db.prepare('ALTER TABLE boards ADD COLUMN edit_token_hash TEXT').run()
  }
  if (!names.has('updated_at')) {
    await db.prepare('ALTER TABLE boards ADD COLUMN updated_at TEXT').run()
  }

  await db
    .prepare(
      `UPDATE boards
       SET updated_at = created_at
       WHERE updated_at IS NULL OR updated_at = ''`,
    )
    .run()
}

export function parseStoredBoard(row: BoardRow): NormalizedBoard | 'unsupported' | 'corrupt' {
  if (row.version !== BOARD_VERSION) return 'unsupported'

  try {
    const cells = parseCells(JSON.parse(row.cells_json) as unknown)
    const checked = parseBooleanArray(JSON.parse(row.checked_json) as unknown)
    if (!cells || !checked) return 'corrupt'
    if (row.grid_size !== GRID_SIZE || row.free_center !== 1) return 'corrupt'
    if (typeof row.title !== 'string' || typeof row.code !== 'string' || typeof row.created_at !== 'string') {
      return 'corrupt'
    }

    return {
      version: 1,
      title: sanitizeText(row.title, TITLE_MAX),
      gridSize: 5,
      freeCenter: true,
      cells,
      checked,
    }
  } catch {
    return 'corrupt'
  }
}

export function isUniqueConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /unique constraint failed/i.test(message) || /SQLITE_CONSTRAINT/i.test(message)
}
