import {
  boardUpdatedAt,
  ensureBoardAuthColumns,
  hashEditToken,
  normalizeBoardCode,
  parseSavePayload,
  parseStoredBoard,
  PERMISSION_DENIED,
  READ_LIMIT,
  readEditToken,
  snapshotHash,
  timingSafeEqual,
  UPDATE_LIMIT,
  type BoardRow,
} from '../../_lib/board'
import { clientIp, errorResponse, jsonResponse, readJsonBody, RequestError } from '../../_lib/http'
import { enforceRateLimit } from '../../_lib/rate-limit'

function readCodeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const BOARD_SELECT = `SELECT code, version, title, grid_size, free_center, cells_json, checked_json,
              snapshot_hash, creator_token, created_at, edit_token_hash, updated_at
       FROM boards
       WHERE code = ?
       LIMIT 1`

export const onRequestGet: PagesFunction<Env, 'code'> = async (context) => {
  try {
    await ensureBoardAuthColumns(context.env.DB)

    const allowed = await enforceRateLimit(context.env.DB, `read:${clientIp(context.request)}`, READ_LIMIT)
    if (!allowed) {
      return errorResponse('Too many board lookups from this network. Try again in a few minutes.', 429)
    }

    const code = normalizeBoardCode(readCodeParam(context.params.code))
    if (!code) {
      return errorResponse('Invalid board code.', 400)
    }

    const row = await context.env.DB.prepare(BOARD_SELECT).bind(code).first<BoardRow>()

    if (!row) {
      return errorResponse('Board not found.', 404)
    }

    const stored = parseStoredBoard(row)
    if (stored === 'unsupported') {
      return errorResponse('This board uses an unsupported version.', 422)
    }
    if (stored === 'corrupt') {
      return errorResponse('Saved board data is corrupted.', 500)
    }

    return jsonResponse({
      code: row.code,
      version: stored.version,
      title: stored.title,
      gridSize: stored.gridSize,
      freeCenter: stored.freeCenter,
      cells: stored.cells,
      checked: stored.checked,
      createdAt: row.created_at,
      updatedAt: boardUpdatedAt(row),
    })
  } catch (error) {
    console.error('GET /api/boards/:code failed', error)
    return errorResponse('Failed to load the board.', 500)
  }
}

export const onRequestPut: PagesFunction<Env, 'code'> = async (context) => {
  try {
    await ensureBoardAuthColumns(context.env.DB)

    const allowed = await enforceRateLimit(context.env.DB, `update:${clientIp(context.request)}`, UPDATE_LIMIT)
    if (!allowed) {
      return errorResponse('Too many board saves from this network. Try again in a few minutes.', 429)
    }

    const code = normalizeBoardCode(readCodeParam(context.params.code))
    if (!code) {
      return errorResponse('Invalid board code.', 400)
    }

    const editToken = readEditToken(context.request)
    if (!editToken) {
      return errorResponse(PERMISSION_DENIED, 403)
    }

    let payload: unknown
    try {
      payload = await readJsonBody(context.request)
    } catch (error) {
      if (error instanceof RequestError) return errorResponse(error.message, error.status)
      return errorResponse('Request body must be valid JSON.', 400)
    }

    let parsed
    try {
      parsed = parseSavePayload(payload)
    } catch (error) {
      return errorResponse(error instanceof Error ? error.message : 'Invalid board payload.', 400)
    }

    const row = await context.env.DB.prepare(BOARD_SELECT).bind(code).first<BoardRow>()
    if (!row) {
      return errorResponse('Board not found.', 404)
    }

    const storedHash = row.edit_token_hash?.trim() ?? ''
    if (!storedHash) {
      return errorResponse(PERMISSION_DENIED, 403)
    }

    const providedHash = await hashEditToken(editToken)
    if (!timingSafeEqual(storedHash, providedHash)) {
      return errorResponse(PERMISSION_DENIED, 403)
    }

    const currentUpdatedAt = boardUpdatedAt(row)
    const expectedUpdatedAt =
      isRecord(payload) && typeof payload.expectedUpdatedAt === 'string' ? payload.expectedUpdatedAt.trim() : ''
    if (expectedUpdatedAt && expectedUpdatedAt !== currentUpdatedAt) {
      return errorResponse('This board was updated elsewhere. Reload it and try again.', 409)
    }

    const hash = await snapshotHash(parsed.board)
    const updatedAt = new Date().toISOString()
    const result = await context.env.DB.prepare(
      `UPDATE boards
       SET title = ?,
           grid_size = 5,
           free_center = 1,
           cells_json = ?,
           checked_json = ?,
           snapshot_hash = ?,
           updated_at = ?
       WHERE code = ? AND edit_token_hash = ?`,
    )
      .bind(
        parsed.board.title,
        JSON.stringify(parsed.board.cells),
        JSON.stringify(parsed.board.checked),
        hash,
        updatedAt,
        code,
        storedHash,
      )
      .run()

    if ((result.meta.changes ?? 0) < 1) {
      return errorResponse(PERMISSION_DENIED, 403)
    }

    return jsonResponse({
      code,
      version: 1,
      createdAt: row.created_at,
      updatedAt,
    })
  } catch (error) {
    console.error('PUT /api/boards/:code failed', error)
    return errorResponse('Failed to save the board. Please try again.', 500)
  }
}

export const onRequest: PagesFunction<Env, 'code'> = async (context) => {
  if (context.request.method === 'GET') {
    return onRequestGet(context)
  }
  if (context.request.method === 'PUT') {
    return onRequestPut(context)
  }
  return errorResponse('Method not allowed.', 405)
}
