export type GridSize = 3 | 4 | 5
export type AppMode = 'edit' | 'play'
export type Theme = 'dark' | 'light'

export interface BingoCard {
  title: string
  gridSize: GridSize
  freeCenter: boolean
  cells: string[]
}

export interface PersistedState extends BingoCard {
  checked: boolean[]
  mode: AppMode
  theme: Theme
  boardCode: string
  updatedAt: string
}

export interface WinningLine {
  id: string
  kind: 'row' | 'col' | 'diag'
  index: number
  cells: number[]
}
