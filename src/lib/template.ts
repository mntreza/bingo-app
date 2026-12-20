import type { BingoCard, GridSize } from '../types'
import { cellCount, centerIndex, isOddGrid } from './bingo'

export const STARTER_TITLE = 'Tonight’s Livestream'

export const STARTER_PREDICTIONS = [
  'Host starts late',
  'Stream lags',
  'Chat spams emoji',
  'Unexpected ad break',
  'Host says "guys"',
  'Jump scare',
  'Mic gets muted',
  'Wrong name used',
  'Cat walks on camera',
  'Forgets the ending',
  'Surprise collab',
  'Sudden giveaway',
  'Tech issue at the start',
  'Host laughs hard',
  'Story spoiler',
  'Viewer goal reached',
  'Song played again',
  'Host takes a sip',
  'Chat asks for an encore',
  'Lighting changes',
  'Unexpected guest',
  'Host reads a donation',
  'Game bugs out',
  'Says goodbye then stays',
  'Cliffhanger ending',
]

export function starterCells(size: GridSize): string[] {
  return Array.from({ length: cellCount(size) }, (_, index) => STARTER_PREDICTIONS[index] ?? `Prediction ${index + 1}`)
}

export function createStarterCard(): BingoCard {
  const gridSize: GridSize = 5
  const cells = starterCells(gridSize)
  if (isOddGrid(gridSize)) {
    cells[centerIndex(gridSize)] = 'Biggest crowd moment'
  }
  return {
    title: STARTER_TITLE,
    gridSize,
    freeCenter: true,
    cells,
  }
}
