import { normalizeBoardCode, parseStoredBoard, READ_LIMIT, type BoardRow } from '../../_lib/board'
import { clientIp, errorResponse, jsonResponse } from '../../_lib/http'
import { enforceRateLimit } from '../../_lib/rate-limit'

function readCodeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

export const onRequestGet: PagesFunction<Env, 'code'> = async (context) => {
  try {
    const allowed = await enforceRateLimit(context.env.DB, `read:${clientIp(context.request)}`, READ_LIMIT)
    if (!allowed) {
      return errorResponse('Too many board lookups from this network. Try again in a few minutes.', 429)
    }

    const code = normalizeBoardCode(readCodeParam(context.params.code))
    if (!code) {
      return errorResponse('Board codes must be 8 characters using A–Z and 2–9, excluding O, 0, I, and 1.', 400)
    }

    const row = await context.env.DB.prepare(
      `SELECT code, version, title, grid_size, free_center, cells_json, checked_json,
              snapshot_hash, creator_token, created_at
       FROM boards
       WHERE code = ?
       LIMIT 1`,
    )
      .bind(code)
      .first<BoardRow>()

    if (!row) {
      return errorResponse('Board code not found.', 404)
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
    })
  } catch (error) {
    console.error('GET /api/boards/:code failed', error)
    return errorResponse('Unable to load the board right now. Please try again.', 500)
  }
}

export const onRequest: PagesFunction<Env, 'code'> = async (context) => {
  if (context.request.method === 'GET') {
    return onRequestGet(context)
  }
  return errorResponse('Method not allowed.', 405)
}
