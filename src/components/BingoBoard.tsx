import { useLayoutEffect, useRef } from 'react'
import type { AppMode, BingoCard, WinningLine } from '../types'
import { displayText, effectiveChecked, isFreeCell, winningCellSet } from '../lib/bingo'
import { fitNode } from '../lib/fitText'
import { FittedText } from './FittedText'

interface BingoBoardProps {
  card: BingoCard
  checked: boolean[]
  mode: AppMode
  lines: WinningLine[]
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

export function BingoBoard({ card, checked, mode, lines, onToggle, onEditCell }: BingoBoardProps) {
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxPx = maxFontForGrid(card.gridSize)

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
          const free = isFreeCell(card, index)
          const text = displayText(card, index)
          const isChecked = marked[index] ?? false
          const isWin = winners.has(index)

          if (mode === 'edit') {
            return (
              <label
                key={index}
                className={`bingo-cell edit-cell ${free ? 'is-free' : ''} ${isWin ? 'is-win' : ''}`}
              >
                <span className="sr-only">Kotak {index + 1}</span>
                {free ? (
                  <FittedText text="FREE" className="cell-label" maxPx={maxPx} />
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
              className={`bingo-cell play-cell ${isChecked ? 'is-checked' : ''} ${isWin ? 'is-win' : ''} ${free ? 'is-free' : ''}`}
              aria-pressed={isChecked}
              aria-label={`${text || `Kotak ${index + 1}`}${isChecked ? ', sudah ditandai' : ''}`}
              onClick={() => onToggle(index)}
              disabled={free}
            >
              <span className="stamp-slot" aria-hidden="true">
                {isChecked ? <span className="stamp">✓</span> : null}
              </span>
              <FittedText
                text={text || '—'}
                className="cell-label"
                maxPx={maxPx}
                fitKey={isChecked ? 'checked' : 'open'}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
