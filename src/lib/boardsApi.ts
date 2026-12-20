import type { BingoCard } from '../types'
import { isValidBoardCode, normalizeBoardCodeInput } from './boardCodes'

export const PERMISSION_DENIED = 'You do not have permission to update this board.'

export interface SavedBoardPayload {
  version: 1
  title: string
  gridSize: 5
  freeCenter: true
  cells: string[]
  checked: boolean[]
  creatorToken?: string
  expectedUpdatedAt?: string
}

export interface SaveBoardResult {
  code: string
  version: 1
  createdAt: string
  updatedAt: string
  editToken?: string
}

export interface LoadedBoard extends BingoCard {
  code: string
  version: number
  checked: boolean[]
  createdAt: string
  updatedAt: string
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
    | 'forbidden'
    | 'conflict'
    | 'unknown'

  constructor(message: string, status: number, kind: BoardApiError['kind']) {
    super(message)
    this.status = status
    this.kind = kind
  }
}

function kindFromStatus(status: number, message: string): BoardApiError['kind'] {
  if (status === 400) return 'invalid'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'conflict'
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

export function userFacingBoardError(error: unknown, action: 'save' | 'load' = 'load'): string {
  if (error instanceof BoardApiError) {
    if (error.kind === 'forbidden') return PERMISSION_DENIED
    if (error.kind === 'invalid') return 'Invalid board code.'
    if (error.kind === 'not_found') return 'Board not found.'
    if (error.kind === 'conflict') return error.message
    if (error.kind === 'network') {
      return action === 'save' ? 'Failed to save the board. Please try again.' : 'Failed to load the board.'
    }
    if (error.kind === 'corrupt') return 'Failed to load the board.'
    if (error.kind === 'unsupported') return 'Failed to load the board.'
    if (error.kind === 'rate_limit') return error.message
    if (error.kind === 'database') {
      return action === 'save' ? 'Failed to save the board. Please try again.' : 'Failed to load the board.'
    }
    if (action === 'save') return 'Failed to save the board. Please try again.'
    return error.message || 'Failed to load the board.'
  }
  return action === 'save' ? 'Failed to save the board. Please try again.' : 'Failed to load the board.'
}

function parseLoadedBoard(body: Partial<LoadedBoard>, fallbackCode: string): LoadedBoard {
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
    code: typeof body.code === 'string' ? body.code : fallbackCode,
    version: 1,
    title: body.title,
    gridSize: 5,
    freeCenter: true,
    cells: body.cells.map((cell) => (typeof cell === 'string' ? cell : '')),
    checked: body.checked.map((value) => Boolean(value)),
    createdAt: typeof body.createdAt === 'string' ? body.createdAt : '',
    updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : typeof body.createdAt === 'string' ? body.createdAt : '',
  }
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
  if (typeof body.code !== 'string' || typeof body.createdAt !== 'string' || typeof body.editToken !== 'string') {
    throw new BoardApiError('The board service returned an unexpected response.', 500, 'database')
  }

  return {
    code: body.code,
    version: 1,
    createdAt: body.createdAt,
    updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : body.createdAt,
    editToken: body.editToken,
  }
}

export async function updateBoard(
  code: string,
  payload: SavedBoardPayload,
  editToken: string | null,
): Promise<SaveBoardResult> {
  const normalized = normalizeBoardCodeInput(code)
  if (!isValidBoardCode(normalized)) {
    throw new BoardApiError('Invalid board code.', 400, 'invalid')
  }

  let response: Response
  try {
    response = await fetch(`/api/boards/${encodeURIComponent(normalized)}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        ...(editToken ? { 'X-Board-Edit-Token': editToken } : {}),
      },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new BoardApiError('Network error. Check your connection and try again.', 0, 'network')
  }

  if (!response.ok) {
    throw await parseError(response)
  }

  const body = (await response.json()) as Partial<SaveBoardResult>
  if (typeof body.code !== 'string' || typeof body.updatedAt !== 'string') {
    throw new BoardApiError('The board service returned an unexpected response.', 500, 'database')
  }

  return {
    code: body.code,
    version: 1,
    createdAt: typeof body.createdAt === 'string' ? body.createdAt : '',
    updatedAt: body.updatedAt,
  }
}

export async function loadBoard(rawCode: string): Promise<LoadedBoard> {
  const code = normalizeBoardCodeInput(rawCode)
  if (!isValidBoardCode(code)) {
    throw new BoardApiError('Invalid board code.', 400, 'invalid')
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

  return parseLoadedBoard((await response.json()) as Partial<LoadedBoard>, code)
}
