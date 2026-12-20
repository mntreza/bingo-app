import type { AppMode, BingoCard, GridSize, PersistedState, Theme } from '../types'
import { cellCount, emptyChecked, isOddGrid } from './bingo'
import { isValidBoardCode, normalizeBoardCodeInput } from './boardCodes'
import { createStarterCard } from './template'

const STORAGE_KEY = 'prediction-bingo-v1'

function isGridSize(value: unknown): value is GridSize {
  return value === 3 || value === 4 || value === 5
}

function isMode(value: unknown): value is AppMode {
  return value === 'edit' || value === 'play'
}

function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light'
}

function normalizeCard(raw: Partial<BingoCard> | null | undefined): BingoCard | null {
  if (!raw || !isGridSize(raw.gridSize) || !Array.isArray(raw.cells)) return null
  const size = raw.gridSize
  const count = cellCount(size)
  const cells = Array.from({ length: count }, (_, index) => {
    const value = raw.cells?.[index]
    return typeof value === 'string' ? value : ''
  })
  return {
    title: typeof raw.title === 'string' ? raw.title : '',
    gridSize: size,
    freeCenter: Boolean(raw.freeCenter),
    cells,
  }
}

export function defaultState(): PersistedState {
  const card = createStarterCard()
  return {
    ...card,
    checked: emptyChecked(card.gridSize, card.freeCenter),
    mode: 'play',
    theme: 'light',
    boardCode: '',
    updatedAt: '',
  }
}

export function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    const card = normalizeCard(parsed)
    if (!card) return defaultState()
    const checked = Array.from({ length: cellCount(card.gridSize) }, (_, index) =>
      Boolean(parsed.checked?.[index]),
    )
    if (card.freeCenter && isOddGrid(card.gridSize)) {
      checked[Math.floor(checked.length / 2)] = true
    }
    const boardCode =
      typeof parsed.boardCode === 'string' && isValidBoardCode(normalizeBoardCodeInput(parsed.boardCode))
        ? normalizeBoardCodeInput(parsed.boardCode)
        : ''
    return {
      ...card,
      checked,
      mode: isMode(parsed.mode) ? parsed.mode : 'play',
      theme: isTheme(parsed.theme) ? parsed.theme : 'light',
      boardCode,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return defaultState()
  }
}

export function saveState(state: PersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore quota / private-mode failures; the app still works in-memory.
  }
}
