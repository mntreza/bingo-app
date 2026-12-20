import type { BingoCard, Theme, WinningLine } from '../types'
import { displayText, effectiveChecked, winningCellSet } from './bingo'

interface Palette {
  bg: string
  panel: string
  cell: string
  cellChecked: string
  cellWin: string
  text: string
  muted: string
  accent: string
  stamp: string
  border: string
}

const DARK: Palette = {
  bg: '#0b1220',
  panel: '#121a2b',
  cell: '#1a2438',
  cellChecked: '#134e4a',
  cellWin: '#854d0e',
  text: '#f8fafc',
  muted: '#94a3b8',
  accent: '#fbbf24',
  stamp: '#5eead4',
  border: '#334155',
}

const LIGHT: Palette = {
  bg: '#f4efe6',
  panel: '#fffaf2',
  cell: '#ffffff',
  cellChecked: '#ccfbf1',
  cellWin: '#fde68a',
  text: '#1e293b',
  muted: '#64748b',
  accent: '#b45309',
  stamp: '#0f766e',
  border: '#d6d3d1',
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = ''

  const pushCurrent = () => {
    if (current) lines.push(current)
    current = ''
  }

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
      continue
    }
    if (current) pushCurrent()
    if (ctx.measureText(word).width <= maxWidth) {
      current = word
      continue
    }
    let chunk = ''
    for (const char of word) {
      const next = chunk + char
      if (ctx.measureText(next).width <= maxWidth) {
        chunk = next
      } else {
        if (chunk) lines.push(chunk)
        chunk = char
      }
    }
    current = chunk
  }
  pushCurrent()

  if (lines.length <= maxLines) return lines
  const clipped = lines.slice(0, maxLines)
  const last = clipped[maxLines - 1] ?? ''
  clipped[maxLines - 1] = last.length > 1 ? `${last.slice(0, Math.max(1, last.length - 1))}…` : '…'
  return clipped
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export async function renderBingoPng(
  card: BingoCard,
  checked: boolean[],
  lines: WinningLine[],
  theme: Theme,
): Promise<Blob> {
  const palette = theme === 'dark' ? DARK : LIGHT
  const size = 1600
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas tidak tersedia')

  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, size, size)

  roundRect(ctx, 48, 48, size - 96, size - 96, 48)
  ctx.fillStyle = palette.panel
  ctx.fill()

  const title = card.title.trim() || 'Prediction Bingo'
  ctx.fillStyle = palette.text
  ctx.font = '700 64px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const titleLines = wrapText(ctx, title, size - 220, 2)
  titleLines.forEach((line, index) => {
    ctx.fillText(line, size / 2, 130 + index * 70)
  })

  ctx.fillStyle = palette.accent
  ctx.font = '700 36px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(lines.length > 0 ? `BINGO × ${lines.length}` : 'Prediction Bingo', size / 2, 250)

  const gridTop = 300
  const gridSizePx = 1180
  const gap = 16
  const cell = (gridSizePx - gap * (card.gridSize - 1)) / card.gridSize
  const originX = (size - gridSizePx) / 2
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxLines = card.gridSize === 3 ? 5 : 4
  const fontSize = card.gridSize === 3 ? 42 : card.gridSize === 4 ? 34 : 28

  for (let index = 0; index < card.cells.length; index += 1) {
    const row = Math.floor(index / card.gridSize)
    const col = index % card.gridSize
    const x = originX + col * (cell + gap)
    const y = gridTop + row * (cell + gap)
    const isChecked = marked[index] ?? false
    const isWin = winners.has(index)

    roundRect(ctx, x, y, cell, cell, 22)
    ctx.fillStyle = isWin ? palette.cellWin : isChecked ? palette.cellChecked : palette.cell
    ctx.fill()
    ctx.lineWidth = isWin ? 8 : 3
    ctx.strokeStyle = isWin ? palette.accent : palette.border
    ctx.stroke()

    const label = displayText(card, index) || ' '
    ctx.fillStyle = palette.text
    ctx.font = `650 ${fontSize}px "Segoe UI", system-ui, sans-serif`
    const textLines = wrapText(ctx, label, cell - 28, maxLines)
    const lineHeight = fontSize * 1.15
    const blockHeight = textLines.length * lineHeight
    textLines.forEach((line, lineIndex) => {
      ctx.fillText(line, x + cell / 2, y + cell / 2 - blockHeight / 2 + lineHeight / 2 + lineIndex * lineHeight)
    })

    if (isChecked) {
      ctx.beginPath()
      ctx.fillStyle = palette.stamp
      ctx.arc(x + cell - 28, y + 28, 16, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = theme === 'dark' ? '#042f2e' : '#ffffff'
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif'
      ctx.fillText('✓', x + cell - 28, y + 29)
    }
  }

  ctx.fillStyle = palette.muted
  ctx.font = '500 28px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('Dibuat dengan Prediction Bingo Maker', size / 2, size - 78)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((value) => resolve(value), 'image/png')
  })
  if (!blob) throw new Error('Gagal membuat PNG')
  return blob
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()

  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent)
  if (isIos) {
    window.open(url, '_blank', 'noopener')
  }

  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function pngFilename(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'prediction-bingo'}.png`
}
