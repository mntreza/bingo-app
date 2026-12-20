import type { BingoCard, GridSize, WinningLine } from '../types'

export const GRID_SIZES: GridSize[] = [3, 4, 5]

export function cellCount(size: GridSize): number {
  return size * size
}

export function isOddGrid(size: GridSize): boolean {
  return size % 2 === 1
}

export function centerIndex(size: GridSize): number {
  return Math.floor(cellCount(size) / 2)
}

export function isFreeCell(card: Pick<BingoCard, 'gridSize' | 'freeCenter'>, index: number): boolean {
  return card.freeCenter && isOddGrid(card.gridSize) && index === centerIndex(card.gridSize)
}

export function displayText(card: BingoCard, index: number): string {
  if (isFreeCell(card, index)) return ''
  return card.cells[index] ?? ''
}

export function predictionCapacity(card: Pick<BingoCard, 'gridSize' | 'freeCenter'>): number {
  const total = cellCount(card.gridSize)
  return card.freeCenter && isOddGrid(card.gridSize) ? total - 1 : total
}

export function predictionCompleted(
  card: Pick<BingoCard, 'gridSize' | 'freeCenter'>,
  checked: boolean[],
): number {
  return effectiveChecked(card, checked).reduce((count, value, index) => {
    if (!value || isFreeCell(card, index)) return count
    return count + 1
  }, 0)
}

export function effectiveChecked(
  card: Pick<BingoCard, 'gridSize' | 'freeCenter'>,
  checked: boolean[],
): boolean[] {
  return checked.map((value, index) => value || isFreeCell(card, index))
}

export function emptyChecked(size: GridSize, freeCenter: boolean): boolean[] {
  const checked = Array.from({ length: cellCount(size) }, () => false)
  if (freeCenter && isOddGrid(size)) {
    checked[centerIndex(size)] = true
  }
  return checked
}

export function resizeCells(cells: string[], nextSize: GridSize, filler: string[]): string[] {
  const nextCount = cellCount(nextSize)
  if (cells.length >= nextCount) return cells.slice(0, nextCount)

  const used = new Set(cells.map((cell) => cell.trim()).filter(Boolean))
  const extras = filler.filter((item) => item.trim() && !used.has(item.trim()))
  const next = [...cells]
  let extraIndex = 0
  while (next.length < nextCount) {
    next.push(extras[extraIndex] ?? '')
    extraIndex += 1
  }
  return next
}

export function resizeChecked(
  checked: boolean[],
  nextSize: GridSize,
  freeCenter: boolean,
): boolean[] {
  const next = emptyChecked(nextSize, freeCenter)
  const limit = Math.min(checked.length, next.length)
  for (let i = 0; i < limit; i += 1) {
    next[i] = checked[i] ?? false
  }
  if (freeCenter && isOddGrid(nextSize)) {
    next[centerIndex(nextSize)] = true
  }
  return next
}

export function swapCells(cells: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || from >= cells.length || to >= cells.length) {
    return cells
  }
  const next = [...cells]
  const current = next[from] ?? ''
  next[from] = next[to] ?? ''
  next[to] = current
  return next
}

export function swapChecked(checked: boolean[], from: number, to: number): boolean[] {
  if (from === to || from < 0 || to < 0 || from >= checked.length || to >= checked.length) {
    return checked
  }
  const next = [...checked]
  const current = next[from] ?? false
  next[from] = next[to] ?? false
  next[to] = current
  return next
}

export function shuffleCells(card: BingoCard): string[] {
  const next = [...card.cells]
  const movable: number[] = []
  for (let i = 0; i < next.length; i += 1) {
    if (!isFreeCell(card, i)) movable.push(i)
  }

  const values = movable.map((index) => next[index] ?? '')
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1)
    const current = values[i] ?? ''
    values[i] = values[j] ?? ''
    values[j] = current
  }

  movable.forEach((cellIndex, i) => {
    next[cellIndex] = values[i] ?? ''
  })
  return next
}

function randomIndex(max: number): number {
  if (max <= 1) return 0
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return (buffer[0] ?? 0) % max
}

export function findWinningLines(size: GridSize, checked: boolean[]): WinningLine[] {
  const lines: WinningLine[] = []

  for (let row = 0; row < size; row += 1) {
    const cells = Array.from({ length: size }, (_, col) => row * size + col)
    if (cells.every((index) => checked[index])) {
      lines.push({ id: `row-${row}`, kind: 'row', index: row, cells })
    }
  }

  for (let col = 0; col < size; col += 1) {
    const cells = Array.from({ length: size }, (_, row) => row * size + col)
    if (cells.every((index) => checked[index])) {
      lines.push({ id: `col-${col}`, kind: 'col', index: col, cells })
    }
  }

  const main = Array.from({ length: size }, (_, i) => i * size + i)
  if (main.every((index) => checked[index])) {
    lines.push({ id: 'diag-main', kind: 'diag', index: 0, cells: main })
  }

  const anti = Array.from({ length: size }, (_, i) => i * size + (size - 1 - i))
  if (anti.every((index) => checked[index])) {
    lines.push({ id: 'diag-anti', kind: 'diag', index: 1, cells: anti })
  }

  return lines
}

export function winningCellSet(lines: WinningLine[]): Set<number> {
  const set = new Set<number>()
  for (const line of lines) {
    for (const index of line.cells) set.add(index)
  }
  return set
}

export function cellsToBulkText(card: BingoCard): string {
  return card.cells
    .map((cell, index) => (isFreeCell(card, index) ? '' : cell))
    .join('\n')
}

export function bulkTextToCells(text: string, card: BingoCard): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const count = cellCount(card.gridSize)
  const next = Array.from({ length: count }, (_, index) => {
    if (isFreeCell(card, index)) return card.cells[index] ?? ''
    return (lines[index] ?? '').trimEnd()
  })
  return next
}

