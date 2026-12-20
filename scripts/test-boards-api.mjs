import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{8}$`)

function sampleBoard(overrides = {}) {
  const cells = Array.from({ length: 25 }, (_, index) => (index === 12 ? '' : `Prediction ${index + 1}`))
  const checked = Array.from({ length: 25 }, (_, index) => index === 12)
  return {
    version: 1,
    title: 'Launch Night',
    gridSize: 5,
    freeCenter: true,
    cells,
    checked,
    creatorToken: 'creator-token-1',
    ...overrides,
  }
}

class MockStatement {
  constructor(db, sql) {
    this.db = db
    this.sql = sql.replace(/\s+/g, ' ').trim()
    this.values = []
  }

  bind(...values) {
    this.values = values
    return this
  }

  async first() {
    const rows = await this.#select()
    return rows[0] ?? null
  }

  async all() {
    return { results: await this.#select(), success: true, meta: {} }
  }

  async run() {
    const sql = this.sql
    if (sql.startsWith('INSERT INTO boards')) {
      const [code, title, cellsJson, checkedJson, hash, creatorToken, createdAt] = this.values
      if (this.db.failNextInsertUnique) {
        this.db.failNextInsertUnique = false
        throw new Error('UNIQUE constraint failed: boards.code')
      }
      if (this.db.boards.has(code)) {
        throw new Error('UNIQUE constraint failed: boards.code')
      }
      this.db.boards.set(code, {
        code,
        version: 1,
        title,
        grid_size: 5,
        free_center: 1,
        cells_json: cellsJson,
        checked_json: checkedJson,
        snapshot_hash: hash,
        creator_token: creatorToken,
        created_at: createdAt,
      })
      this.db.insertCount += 1
      return { results: [], success: true, meta: { changes: 1 } }
    }

    if (sql.startsWith('INSERT INTO rate_limits')) {
      const [key, windowStart] = this.values
      this.db.rateLimits.set(key, { key, count: 1, window_start: windowStart })
      return { results: [], success: true, meta: { changes: 1 } }
    }

    if (sql.startsWith('UPDATE rate_limits SET count = count + 1')) {
      const [key] = this.values
      const row = this.db.rateLimits.get(key)
      if (row) row.count += 1
      return { results: [], success: true, meta: { changes: row ? 1 : 0 } }
    }

    throw new Error(`Unhandled run SQL: ${sql}`)
  }

  async #select() {
    const sql = this.sql
    if (sql.startsWith('SELECT count, window_start FROM rate_limits')) {
      const row = this.db.rateLimits.get(this.values[0])
      return row ? [{ count: row.count, window_start: row.window_start }] : []
    }
    if (sql.includes('FROM boards') && sql.includes('WHERE code')) {
      const row = this.db.boards.get(this.values[0])
      return row ? [row] : []
    }
    if (sql.includes('FROM boards') && sql.includes('WHERE creator_token')) {
      const [token, hash] = this.values
      return [...this.db.boards.values()]
        .filter((row) => row.creator_token === token && row.snapshot_hash === hash)
        .slice(0, 1)
        .map((row) => ({ code: row.code, created_at: row.created_at }))
    }
    throw new Error(`Unhandled select SQL: ${sql}`)
  }
}

class MockD1 {
  constructor() {
    this.boards = new Map()
    this.rateLimits = new Map()
    this.failNextInsertUnique = false
    this.insertCount = 0
  }

  prepare(sql) {
    return new MockStatement(this, sql)
  }
}

function createContext({ db, request, params = {} }) {
  return {
    request,
    env: { DB: db, ASSETS: { fetch } },
    params,
    data: {},
    functionPath: new URL(request.url).pathname,
    waitUntil() {},
    passThroughOnException() {},
    next: async () => new Response('next'),
  }
}

async function readJson(response) {
  return { status: response.status, body: await response.json() }
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function loadHandlers() {
  const dir = await mkdtemp(join(tmpdir(), 'bingo-boards-'))
  const outfile = join(dir, 'handlers.mjs')
  await build({
    stdin: {
      contents: `
        export { onRequestPost } from './functions/api/boards.ts'
        export { onRequestGet } from './functions/api/boards/[code].ts'
      `,
      resolveDir: process.cwd(),
      sourcefile: 'test-entry.ts',
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    outfile,
    logLevel: 'silent',
  })
  const mod = await import(pathToFileURL(outfile).href)
  return { ...mod, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

async function postBoard(handler, db, payload, ip = '203.0.113.10') {
  const request = new Request('https://bingo.test/api/boards', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'CF-Connecting-IP': ip,
    },
    body: JSON.stringify(payload),
  })
  return readJson(await handler(createContext({ db, request })))
}

async function getBoard(handler, db, code, ip = '203.0.113.10') {
  const request = new Request(`https://bingo.test/api/boards/${code}`, {
    method: 'GET',
    headers: { 'CF-Connecting-IP': ip },
  })
  return readJson(await handler(createContext({ db, request, params: { code } })))
}

async function main() {
  const { onRequestPost, onRequestGet, cleanup } = await loadHandlers()
  const results = []

  try {
    {
      const db = new MockD1()
      const saved = await postBoard(onRequestPost, db, sampleBoard())
      assert(saved.status === 201, `expected 201, got ${saved.status}`)
      assert(CODE_PATTERN.test(saved.body.code), `code ${saved.body.code} is not in the safe alphabet`)
      assert(!/[O0I1]/.test(saved.body.code), 'code contains ambiguous characters')
      results.push('creates an 8-character unambiguous board code')
    }

    {
      const db = new MockD1()
      db.failNextInsertUnique = true
      const saved = await postBoard(onRequestPost, db, sampleBoard({ creatorToken: 'retry-token' }))
      assert(saved.status === 201, `collision retry expected 201, got ${saved.status}`)
      assert(db.insertCount === 1, 'collision retry should insert after the failed attempt')
      results.push('retries board-code insertion after a uniqueness collision')
    }

    {
      const db = new MockD1()
      const first = await postBoard(onRequestPost, db, sampleBoard())
      const second = await postBoard(onRequestPost, db, sampleBoard())
      assert(first.status === 201 && second.status === 200, 'identical snapshot should reuse the existing code')
      assert(first.body.code === second.body.code, 'deduped save should return the original code')
      assert(db.boards.size === 1, 'deduped save should not insert a second row')
      results.push('reuses the same code for an identical snapshot from the same creatorToken')
    }

    {
      const db = new MockD1()
      const first = await postBoard(onRequestPost, db, sampleBoard())
      const modified = sampleBoard()
      modified.cells[0] = 'Changed prediction'
      const second = await postBoard(onRequestPost, db, modified)
      assert(second.status === 201, 'modified board should create a new snapshot')
      assert(first.body.code !== second.body.code, 'modified board should receive a new code')
      results.push('issues a new code when the same creator saves a modified board')
    }

    {
      const db = new MockD1()
      const dirty = sampleBoard({
        title: '  Launch\u0007 Night  ',
        cells: sampleBoard().cells.map((cell, index) => (index === 0 ? '  Hello\u0001 World  ' : cell)),
      })
      const saved = await postBoard(onRequestPost, db, dirty)
      assert(saved.status === 201, 'sanitized payload should save')
      const loaded = await getBoard(onRequestGet, db, saved.body.code.toLowerCase())
      assert(loaded.status === 200, 'lowercase code should load after normalization')
      assert(loaded.body.title === 'Launch Night', `title was not sanitized: ${loaded.body.title}`)
      assert(loaded.body.cells[0] === 'Hello World', `cell was not sanitized: ${loaded.body.cells[0]}`)
      assert(loaded.body.checked[12] === true, 'Golden Trophy center must stay active')
      assert(!('creatorToken' in loaded.body) && !('creator_token' in loaded.body), 'GET must not leak creator token')
      results.push('sanitizes title/predictions and normalizes board codes')
    }

    {
      const db = new MockD1()
      const invalid = await postBoard(onRequestPost, db, sampleBoard({ gridSize: 4, cells: ['a'] }))
      assert(invalid.status === 400, `invalid payload expected 400, got ${invalid.status}`)
      results.push('rejects invalid save payloads with 400')
    }

    {
      const db = new MockD1()
      const missing = await getBoard(onRequestGet, db, 'B7K9X2MA')
      assert(missing.status === 404, `missing board expected 404, got ${missing.status}`)
      const bad = await getBoard(onRequestGet, db, 'BADCODE!')
      assert(bad.status === 400, `invalid code expected 400, got ${bad.status}`)
      results.push('returns 404 for unknown codes and 400 for invalid formats')
    }

    {
      const db = new MockD1()
      db.boards.set('ABCDEFGH', {
        code: 'ABCDEFGH',
        version: 2,
        title: 'Old',
        grid_size: 5,
        free_center: 1,
        cells_json: JSON.stringify(sampleBoard().cells),
        checked_json: JSON.stringify(sampleBoard().checked),
        snapshot_hash: 'abc',
        creator_token: null,
        created_at: new Date().toISOString(),
      })
      const unsupported = await getBoard(onRequestGet, db, 'ABCDEFGH')
      assert(unsupported.status === 422, `unsupported version expected 422, got ${unsupported.status}`)
      results.push('returns 422 for unsupported stored versions')
    }

    {
      const db = new MockD1()
      let lastStatus = 0
      for (let i = 0; i < 21; i += 1) {
        const payload = sampleBoard({ creatorToken: `rate-token-${i}`, title: `Board ${i}` })
        lastStatus = (await postBoard(onRequestPost, db, payload, '198.51.100.20')).status
      }
      assert(lastStatus === 429, `21st save expected 429, got ${lastStatus}`)
      results.push('rate-limits saves per IP')
    }

    console.log(results.map((item) => `PASS ${item}`).join('\n'))
  } finally {
    await cleanup()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
