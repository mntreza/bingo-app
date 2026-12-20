import {
  generateBoardCode,
  isUniqueConstraintError,
  parseSavePayload,
  SAVE_LIMIT,
  snapshotHash,
} from '../_lib/board'
import { clientIp, errorResponse, jsonResponse, readJsonBody, RequestError } from '../_lib/http'
import { enforceRateLimit } from '../_lib/rate-limit'

const MAX_CODE_ATTEMPTS = 8

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const allowed = await enforceRateLimit(context.env.DB, `save:${clientIp(context.request)}`, SAVE_LIMIT)
    if (!allowed) {
      return errorResponse('Too many board saves from this network. Try again in a few minutes.', 429)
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

    const hash = await snapshotHash(parsed.board)
    if (parsed.creatorToken) {
      const existing = await context.env.DB.prepare(
        `SELECT code, created_at
         FROM boards
         WHERE creator_token = ? AND snapshot_hash = ?
         LIMIT 1`,
      )
        .bind(parsed.creatorToken, hash)
        .first<{ code: string; created_at: string }>()

      if (existing) {
        return jsonResponse({ code: existing.code, version: 1, createdAt: existing.created_at }, 200)
      }
    }

    const createdAt = new Date().toISOString()
    const cellsJson = JSON.stringify(parsed.board.cells)
    const checkedJson = JSON.stringify(parsed.board.checked)

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const code = generateBoardCode()
      try {
        await context.env.DB.prepare(
          `INSERT INTO boards (
             code, version, title, grid_size, free_center, cells_json, checked_json,
             snapshot_hash, creator_token, created_at
           ) VALUES (?, 1, ?, 5, 1, ?, ?, ?, ?, ?)`,
        )
          .bind(
            code,
            parsed.board.title,
            cellsJson,
            checkedJson,
            hash,
            parsed.creatorToken,
            createdAt,
          )
          .run()

        return jsonResponse({ code, version: 1, createdAt }, 201)
      } catch (error) {
        if (isUniqueConstraintError(error) && attempt < MAX_CODE_ATTEMPTS - 1) {
          continue
        }
        throw error
      }
    }

    return errorResponse('Unable to allocate a board code. Please try again.', 500)
  } catch (error) {
    console.error('POST /api/boards failed', error)
    return errorResponse('Unable to save the board right now. Please try again.', 500)
  }
}

export const onRequest: PagesFunction<Env> = async (context) => {
  if (context.request.method === 'POST') {
    return onRequestPost(context)
  }
  return errorResponse('Method not allowed.', 405)
}
