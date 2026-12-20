import type { BingoCard, GridSize } from '../types'
import { cellCount, centerIndex, isOddGrid } from './bingo'

export const STARTER_TITLE = 'Live Streaming Malam Ini'

export const STARTER_PREDICTIONS = [
  'Host telat mulai',
  'Ada yang nge-lag',
  'Chat spam emoji',
  'Iklan tiba-tiba',
  'Host bilang "guys"',
  'Ada jump scare',
  'Mic-nya ke-mute',
  'Salah sebut nama',
  'Kucing lewat di kamera',
  'Lupa ending-nya',
  'Collab mendadak',
  'Giveaway dadakan',
  'Teknis error di awal',
  'Host ketawa ngakak',
  'Ada spoiler cerita',
  'Viewer tembus target',
  'Lagu diputar ulang',
  'Host minum dulu',
  'Chat minta encore',
  'Lighting berubah',
  'Tamu tak terduga',
  'Host baca donasi',
  'Game-nya nge-bug',
  'Pamit tapi lanjut',
  'Ending cliffhanger',
]

export function starterCells(size: GridSize): string[] {
  return Array.from({ length: cellCount(size) }, (_, index) => STARTER_PREDICTIONS[index] ?? `Prediksi ${index + 1}`)
}

export function createStarterCard(): BingoCard {
  const gridSize: GridSize = 5
  const cells = starterCells(gridSize)
  if (isOddGrid(gridSize)) {
    cells[centerIndex(gridSize)] = 'Momen paling ramai'
  }
  return {
    title: STARTER_TITLE,
    gridSize,
    freeCenter: true,
    cells,
  }
}
