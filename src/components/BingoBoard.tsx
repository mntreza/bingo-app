import { useLayoutEffect, useRef } from 'react'
import type { AppMode, BingoCard, WinningLine } from '../types'
import { displayText, effectiveChecked, isFreeCell, winningCellSet } from '../lib/bingo'
import { fitNode } from '../lib/fitText'
import { FittedText } from './FittedText'
import { GoldenTrophy } from './GoldenTrophy'
import { CheckIcon } from './Icons'

interface BingoBoardProps {
  card: BingoCard
  checked: boolean[]
  mode: AppMode
  lines: WinningLine[]
  celebratingCells?: Set<number>
  onToggle: (index: number) => void
  onEditCell: (index: number, value: string) => void
}

function maxFontForGrid(size: BingoCard['gridSize']): number {
  if (size === 3) return 22
  if (size === 4) return 18
  return 15
}

function FittedTextarea({
  value,
  placeholder,
  maxPx,
  onChange,
}: {
  value: string
  placeholder: string
  maxPx: number
  onChange: (value: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return

    const cell = node.closest('.bingo-cell')
    if (!(cell instanceof HTMLElement)) return

    const fit = () => fitNode(node, cell, value || placeholder, maxPx, 8)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(cell)
    return () => observer.disconnect()
  }, [value, placeholder, maxPx])

  return (
    <textarea
      ref={ref}
      className="cell-input"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      rows={1}
    />
  )
}

export function BingoBoard({
  card,
  checked,
  mode,
  lines,
  celebratingCells,
  onToggle,
  onEditCell,
}: BingoBoardProps) {
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxPx = maxFontForGrid(card.gridSize)
  const winOrder = new Map<number, number>()
  let order = 0
  for (const line of lines) {
    for (const index of line.cells) {
      if (!winOrder.has(index)) {
        winOrder.set(index, order)
        order += 1
      }
    }
  }

  return (
    <div className="board-shell">
      <div
        className={`bingo-board grid-${card.gridSize}`}
        style={{
          gridTemplateColumns: `repeat(${card.gridSize}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${card.gridSize}, minmax(0, 1fr))`,
        }}
        role="grid"
        aria-label="Papan bingo prediksi"
      >
        {card.cells.map((_, index) => {
          const trophy = isFreeCell(card, index)
          const text = displayText(card, index)
          const isChecked = marked[index] ?? false
          const isWin = winners.has(index)
          const isCelebrating = celebratingCells?.has(index) ?? false
          const delay = winOrder.get(index) ?? 0

          if (mode === 'edit') {
            return (
              <label
                key={index}
                className={`bingo-cell edit-cell ${trophy ? 'is-trophy' : ''} ${isWin ? 'is-win' : ''}`}
              >
                <span className="sr-only">
                  {trophy ? 'Kotak tengah Piala Emas, otomatis selesai dan tidak dapat diedit' : `Kotak ${index + 1}`}
                </span>
                {trophy ? (
                  <GoldenTrophy className="trophy-mark" />
                ) : (
                  <FittedTextarea
                    value={card.cells[index] ?? ''}
                    placeholder={`Prediksi ${index + 1}`}
                    maxPx={maxPx}
                    onChange={(value) => onEditCell(index, value)}
                  />
                )}
              </label>
            )
          }

          return (
            <button
              key={index}
              type="button"
              className={`bingo-cell play-cell ${isChecked ? 'is-checked' : ''} ${isWin ? 'is-win' : ''} ${trophy ? 'is-trophy' : ''} ${isCelebrating ? 'is-celebrating' : ''}`}
              style={isCelebrating ? { animationDelay: `${delay * 70}ms` } : undefined}
              aria-pressed={isChecked}
              aria-label={
                trophy
                  ? 'Kotak tengah Piala Emas, otomatis selesai dan tidak dapat dibatalkan'
                  : `${text || `Kotak ${index + 1}`}${isChecked ? ', sudah ditandai' : ''}`
              }
              onClick={() => onToggle(index)}
              disabled={trophy}
            >
              {trophy ? (
                <GoldenTrophy className="trophy-mark" />
              ) : (
                <>
                  {isChecked ? (
                    <span className="stamp" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  ) : null}
                  <FittedText
                    text={text || '—'}
                    className="cell-label"
                    maxPx={maxPx}
                    fitKey={isChecked ? 'checked' : 'open'}
                  />
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
