import type { BingoCard } from '../types'

export interface BoardSnapshot {
  title: string
  gridSize: BingoCard['gridSize']
  freeCenter: boolean
  cells: string[]
  checked: boolean[]
}

export function createBoardSnapshot(
  card: BingoCard,
  checked: boolean[],
): BoardSnapshot {
  return {
    title: card.title,
    gridSize: card.gridSize,
    freeCenter: card.freeCenter,
    cells: [...card.cells],
    checked: [...checked],
  }
}

export function snapshotsEqual(left: BoardSnapshot, right: BoardSnapshot): boolean {
  return (
    left.title === right.title &&
    left.gridSize === right.gridSize &&
    left.freeCenter === right.freeCenter &&
    left.cells.length === right.cells.length &&
    left.checked.length === right.checked.length &&
    left.cells.every((cell, index) => cell === right.cells[index]) &&
    left.checked.every((value, index) => value === right.checked[index])
  )
}
