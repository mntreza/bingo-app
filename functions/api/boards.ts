import {
  ensureBoardAuthColumns,
  generateBoardCode,
  generateEditToken,
  hashEditToken,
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
    await ensureBoardAuthColumns(context.env.DB)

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
    const createdAt = new Date().toISOString()
    const cellsJson = JSON.stringify(parsed.board.cells)
    const checkedJson = JSON.stringify(parsed.board.checked)
    const editToken = generateEditToken()
    const editTokenHash = await hashEditToken(editToken)

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const code = generateBoardCode()
      try {
        await context.env.DB.prepare(
          `INSERT INTO boards (
             code, version, title, grid_size, free_center, cells_json, checked_json,
             snapshot_hash, creator_token, created_at, edit_token_hash, updated_at
           ) VALUES (?, 1, ?, 5, 1, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            code,
            parsed.board.title,
            cellsJson,
            checkedJson,
            hash,
            parsed.creatorToken,
            createdAt,
            editTokenHash,
            createdAt,
          )
          .run()

        return jsonResponse(
          { code, version: 1, createdAt, updatedAt: createdAt, editToken },
          201,
        )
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
    return errorResponse('Failed to save the board. Please try again.', 500)
  }
}

export const onRequest: PagesFunction<Env> = async (context) => {
  if (context.request.method === 'POST') {
    return onRequestPost(context)
  }
  return errorResponse('Method not allowed.', 405)
}
