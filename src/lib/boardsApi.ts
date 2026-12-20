import type { BingoCard } from '../types'
import { isValidBoardCode, normalizeBoardCodeInput } from './boardCodes'

export interface SavedBoardPayload {
  version: 1
  title: string
  gridSize: 5
  freeCenter: true
  cells: string[]
  checked: boolean[]
  creatorToken?: string
}

export interface SaveBoardResult {
  code: string
  version: 1
  createdAt: string
}

export interface LoadedBoard extends BingoCard {
  code: string
  version: number
  checked: boolean[]
  createdAt: string
}

export class BoardApiError extends Error {
  readonly status: number
  readonly kind:
    | 'invalid'
    | 'not_found'
    | 'network'
    | 'database'
    | 'corrupt'
    | 'unsupported'
    | 'rate_limit'
    | 'unknown'

  constructor(message: string, status: number, kind: BoardApiError['kind']) {
    super(message)
    this.status = status
    this.kind = kind
  }
}

function kindFromStatus(status: number, message: string): BoardApiError['kind'] {
  if (status === 400) return 'invalid'
  if (status === 404) return 'not_found'
  if (status === 422) return 'unsupported'
  if (status === 429) return 'rate_limit'
  if (status === 500 && /corrupt/i.test(message)) return 'corrupt'
  if (status >= 500) return 'database'
  return 'unknown'
}

async function parseError(response: Response): Promise<BoardApiError> {
  let message = 'Something went wrong. Please try again.'
  try {
    const body = (await response.json()) as { error?: unknown }
    if (typeof body.error === 'string' && body.error.trim()) {
      message = body.error
    }
  } catch {
    // Keep the generic message when the error body is not JSON.
  }
  return new BoardApiError(message, response.status, kindFromStatus(response.status, message))
}

export function userFacingBoardError(error: unknown): string {
  if (error instanceof BoardApiError) {
    if (error.kind === 'invalid') return error.message || 'That board code is invalid.'
    if (error.kind === 'not_found') return 'No Bingo Board was found for that code.'
    if (error.kind === 'network') return 'Network error. Check your connection and try again.'
    if (error.kind === 'corrupt') return 'The saved board data is corrupted and cannot be loaded.'
    if (error.kind === 'unsupported') return 'This board was saved with an unsupported version.'
    if (error.kind === 'rate_limit') return error.message
    if (error.kind === 'database') return 'The board service is unavailable right now. Please try again.'
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

export async function saveBoard(payload: SavedBoardPayload): Promise<SaveBoardResult> {
  let response: Response
  try {
    response = await fetch('/api/boards', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new BoardApiError('Network error. Check your connection and try again.', 0, 'network')
  }

  if (!response.ok) {
    throw await parseError(response)
  }

  const body = (await response.json()) as Partial<SaveBoardResult>
  if (typeof body.code !== 'string' || typeof body.createdAt !== 'string') {
    throw new BoardApiError('The board service returned an unexpected response.', 500, 'database')
  }

  return { code: body.code, version: 1, createdAt: body.createdAt }
}

export async function loadBoard(rawCode: string): Promise<LoadedBoard> {
  const code = normalizeBoardCodeInput(rawCode)
  if (!isValidBoardCode(code)) {
    throw new BoardApiError(
      'Board codes must be 8 characters using A–Z and 2–9, excluding O, 0, I, and 1.',
      400,
      'invalid',
    )
  }

  let response: Response
  try {
    response = await fetch(`/api/boards/${encodeURIComponent(code)}`)
  } catch {
    throw new BoardApiError('Network error. Check your connection and try again.', 0, 'network')
  }

  if (!response.ok) {
    throw await parseError(response)
  }

  const body = (await response.json()) as Partial<LoadedBoard>
  if (
    body.version !== 1 ||
    typeof body.title !== 'string' ||
    body.gridSize !== 5 ||
    body.freeCenter !== true ||
    !Array.isArray(body.cells) ||
    body.cells.length !== 25 ||
    !Array.isArray(body.checked) ||
    body.checked.length !== 25
  ) {
    if (typeof body.version === 'number' && body.version !== 1) {
      throw new BoardApiError('This board was saved with an unsupported version.', 422, 'unsupported')
    }
    throw new BoardApiError('The saved board data is corrupted and cannot be loaded.', 500, 'corrupt')
  }

  return {
    code: typeof body.code === 'string' ? body.code : code,
    version: 1,
    title: body.title,
    gridSize: 5,
    freeCenter: true,
    cells: body.cells.map((cell) => (typeof cell === 'string' ? cell : '')),
    checked: body.checked.map((value) => Boolean(value)),
    createdAt: typeof body.createdAt === 'string' ? body.createdAt : '',
  }
}
