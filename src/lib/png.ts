import goldenTrophyUrl from '../assets/golden-trophy.png'
import type { BingoCard, Theme, WinningLine } from '../types'
import { displayText, effectiveChecked, isFreeCell, winningCellSet } from './bingo'

interface Palette {
  bg: string
  bgAccent: string
  panel: string
  cell: string
  cellChecked: string
  cellWin: string
  text: string
  muted: string
  gold: string
  goldDeep: string
  goldLight: string
  stamp: string
  border: string
  trophyFill: string
  trophyFillEnd: string
}

const DARK: Palette = {
  bg: '#211D18',
  bgAccent: '#2B251E',
  panel: '#352D23',
  cell: '#352D23',
  cellChecked: '#59472A',
  cellWin: '#6A542C',
  text: '#F5EBDD',
  muted: '#B9A990',
  gold: '#C5A15B',
  goldDeep: '#896626',
  goldLight: '#E8D19A',
  stamp: '#C5A15B',
  border: '#554632',
  trophyFill: '#FFF4D6',
  trophyFillEnd: '#E8D19A',
}

const LIGHT: Palette = {
  bg: '#FAF5E9',
  bgAccent: '#F3EBDD',
  panel: '#FFFDF8',
  cell: '#FFFDF8',
  cellChecked: '#F5E2AE',
  cellWin: '#EED48A',
  text: '#493A26',
  muted: '#85755E',
  gold: '#B38B3D',
  goldDeep: '#896626',
  goldLight: '#E8D19A',
  stamp: '#B38B3D',
  border: '#E4D7B9',
  trophyFill: '#FFF4D6',
  trophyFillEnd: '#E8D19A',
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

function drawTrophy(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, palette: Palette): void {
  const cx = x + size / 2
  const cy = y + size / 2
  const scale = size / 92

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)

  const fill = ctx.createLinearGradient(-18, -28, 18, 28)
  fill.addColorStop(0, palette.trophyFill)
  fill.addColorStop(1, palette.trophyFillEnd)

  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = palette.gold
  ctx.fillStyle = fill
  ctx.lineWidth = 2.2

  ctx.beginPath()
  ctx.moveTo(-16, -24)
  ctx.lineTo(16, -24)
  ctx.quadraticCurveTo(16, -6, 8, 2)
  ctx.lineTo(8, 10)
  ctx.lineTo(-8, 10)
  ctx.lineTo(-8, 2)
  ctx.quadraticCurveTo(-16, -6, -16, -24)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(-16, -18)
  ctx.quadraticCurveTo(-28, -16, -26, -6)
  ctx.quadraticCurveTo(-24, 2, -12, 2)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(16, -18)
  ctx.quadraticCurveTo(28, -16, 26, -6)
  ctx.quadraticCurveTo(24, 2, 12, 2)
  ctx.stroke()

  ctx.fillStyle = palette.goldLight
  ctx.strokeStyle = palette.goldDeep
  ctx.lineWidth = 1.6
  roundRect(ctx, -14, 12, 28, 6, 2)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = palette.gold
  roundRect(ctx, -20, 20, 40, 8, 2.5)
  ctx.fill()
  ctx.stroke()

  ctx.beginPath()
  ctx.fillStyle = palette.goldLight
  ctx.arc(0, -10, 4.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = palette.gold
  ctx.stroke()

  ctx.restore()
}

function loadGoldenTrophyImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        resolve(image)
        return
      }
      resolve(null)
    }
    image.onerror = () => resolve(null)
    image.src = goldenTrophyUrl
  })
}

function drawTrophyImage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  image: HTMLImageElement,
): void {
  const inset = size * 0.11
  const box = size - inset * 2
  const scale = Math.min(box / image.naturalWidth, box / image.naturalHeight)
  const drawWidth = image.naturalWidth * scale
  const drawHeight = image.naturalHeight * scale
  ctx.drawImage(image, x + (size - drawWidth) / 2, y + (size - drawHeight) / 2, drawWidth, drawHeight)
}

export interface ExportStats {
  completed: number
  total: number
  bingos: number
}

export async function renderBingoPng(
  card: BingoCard,
  checked: boolean[],
  lines: WinningLine[],
  theme: Theme,
  stats?: ExportStats,
): Promise<Blob> {
  const palette = theme === 'dark' ? DARK : LIGHT
  const width = 1600
  const outer = 56
  const panelPad = 48
  const gridSizePx = 1180
  const gap = 16
  const brandY = outer + panelPad + 28
  const title = card.title.trim()
  const titleBlock = title ? 86 : 0
  const statsY = brandY + 58 + titleBlock
  const gridTop = statsY + 52
  const height = gridTop + gridSizePx + panelPad + outer
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')

  try {
    await document.fonts.ready
  } catch {
    // Continue with fallback fonts if the webfonts are unavailable.
  }

  const bg = ctx.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, palette.bg)
  bg.addColorStop(1, palette.bgAccent)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  roundRect(ctx, outer, outer, width - outer * 2, height - outer * 2, 40)
  ctx.fillStyle = palette.panel
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = palette.border
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.gold
  ctx.font = '700 42px Cinzel, "Palatino Linotype", Palatino, serif'
  ctx.fillText('Prediction Bingo', width / 2, brandY)

  if (title) {
    ctx.fillStyle = palette.text
    ctx.font = '700 56px Cinzel, "Palatino Linotype", Palatino, serif'
    const titleLines = wrapText(ctx, title, width - 240, 2)
    titleLines.forEach((line, index) => {
      ctx.fillText(line, width / 2, brandY + 62 + index * 62)
    })
  }

  const completed = stats?.completed ?? 0
  const total = stats?.total ?? card.cells.length
  const bingos = stats?.bingos ?? lines.length
  ctx.fillStyle = palette.muted
  ctx.font = '600 30px Inter, "Segoe UI", system-ui, sans-serif'
  ctx.fillText(`Predictions: ${completed}/${total}    Bingos: ${bingos}`, width / 2, statsY)

  const cell = (gridSizePx - gap * (card.gridSize - 1)) / card.gridSize
  const originX = (width - gridSizePx) / 2
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxLines = card.gridSize === 3 ? 5 : 4
  const fontSize = card.gridSize === 3 ? 42 : card.gridSize === 4 ? 34 : 28
  const hasTrophyCell = card.cells.some((_, index) => isFreeCell(card, index))
  const trophyImage = hasTrophyCell ? await loadGoldenTrophyImage() : null

  for (let index = 0; index < card.cells.length; index += 1) {
    const row = Math.floor(index / card.gridSize)
    const col = index % card.gridSize
    const x = originX + col * (cell + gap)
    const y = gridTop + row * (cell + gap)
    const isChecked = marked[index] ?? false
    const isWin = winners.has(index)
    const trophy = isFreeCell(card, index)

    roundRect(ctx, x, y, cell, cell, 18)
    if (trophy) {
      const trophyBg = ctx.createLinearGradient(x, y, x, y + cell)
      trophyBg.addColorStop(0, palette.trophyFill)
      trophyBg.addColorStop(1, palette.trophyFillEnd)
      ctx.fillStyle = trophyBg
    } else {
      ctx.fillStyle = isWin ? palette.cellWin : isChecked ? palette.cellChecked : palette.cell
    }
    ctx.fill()
    ctx.lineWidth = isWin || trophy ? 6 : 3
    ctx.strokeStyle = isWin || trophy ? palette.gold : palette.border
    ctx.stroke()

    if (trophy) {
      if (trophyImage) {
        drawTrophyImage(ctx, x, y, cell, trophyImage)
      } else {
        drawTrophy(ctx, x, y, cell, palette)
      }
      continue
    }

    const label = displayText(card, index) || ' '
    ctx.fillStyle = palette.text
    ctx.font = `600 ${fontSize}px Inter, "Segoe UI", system-ui, sans-serif`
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
      ctx.strokeStyle = theme === 'dark' ? '#211D18' : '#FFFDF8'
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(x + cell - 35, y + 28)
      ctx.lineTo(x + cell - 30, y + 34)
      ctx.lineTo(x + cell - 20, y + 22)
      ctx.stroke()
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((value) => resolve(value), 'image/png')
  })
  if (!blob) throw new Error('Failed to export the image.')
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
