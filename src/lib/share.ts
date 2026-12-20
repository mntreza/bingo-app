import type { BingoCard, GridSize } from '../types'
import { cellCount, isOddGrid } from './bingo'

interface CompactCard {
  t: string
  s: GridSize
  f: 0 | 1
  c: string[]
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  const binary = atob(padded + pad)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function blobFromBytes(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy])
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const stream = blobFromBytes(bytes).stream().pipeThrough(new CompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null
  try {
    const stream = blobFromBytes(bytes).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

function compactFromCard(card: BingoCard): CompactCard {
  return {
    t: card.title,
    s: card.gridSize,
    f: card.freeCenter ? 1 : 0,
    c: card.cells,
  }
}

function cardFromCompact(raw: CompactCard): BingoCard | null {
  if (raw.s !== 3 && raw.s !== 4 && raw.s !== 5) return null
  if (!Array.isArray(raw.c)) return null
  const count = cellCount(raw.s)
  return {
    title: typeof raw.t === 'string' ? raw.t : '',
    gridSize: raw.s,
    freeCenter: raw.f === 1 && isOddGrid(raw.s),
    cells: Array.from({ length: count }, (_, index) => (typeof raw.c[index] === 'string' ? raw.c[index] : '')),
  }
}

export async function encodeCard(card: BingoCard): Promise<string> {
  const json = JSON.stringify(compactFromCard(card))
  const bytes = new TextEncoder().encode(json)
  const compressed = await deflate(bytes)
  if (compressed && compressed.length < bytes.length) {
    return `2.${toBase64Url(compressed)}`
  }
  return `1.${toBase64Url(bytes)}`
}

export async function decodeCard(payload: string): Promise<BingoCard | null> {
  try {
    const [version, data] = payload.split('.', 2)
    if (!data) return null
    const bytes = fromBase64Url(data)
    let jsonBytes = bytes
    if (version === '2') {
      const inflated = await inflate(bytes)
      if (!inflated) return null
      jsonBytes = inflated
    } else if (version !== '1') {
      return null
    }
    const parsed = JSON.parse(new TextDecoder().decode(jsonBytes)) as CompactCard
    return cardFromCompact(parsed)
  } catch {
    return null
  }
}

export function readSharePayload(hash = window.location.hash): string | null {
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(trimmed)
  const fromHash = params.get('c')
  if (fromHash) return fromHash
  const query = new URLSearchParams(window.location.search)
  return query.get('c')
}

export async function buildShareUrl(card: BingoCard): Promise<string> {
  const encoded = await encodeCard(card)
  const url = new URL(window.location.href)
  url.searchParams.delete('c')
  url.hash = `c=${encoded}`
  return url.toString()
}
