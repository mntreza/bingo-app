import {
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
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
  onSwapCells: (from: number, to: number) => void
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

function cellIndexFromPoint(x: number, y: number): number | null {
  const node = document.elementFromPoint(x, y)
  const cell = node instanceof Element ? node.closest('[data-cell-index]') : null
  if (!(cell instanceof HTMLElement)) return null
  const index = Number(cell.dataset.cellIndex)
  return Number.isInteger(index) ? index : null
}

export function BingoBoard({
  card,
  checked,
  mode,
  lines,
  celebratingCells,
  onToggle,
  onEditCell,
  onSwapCells,
}: BingoBoardProps) {
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxPx = maxFontForGrid(card.gridSize)
  const winOrder = new Map<number, number>()
  const dragFrom = useRef<number | null>(null)
  const pointerStart = useRef<{ x: number; y: number; index: number } | null>(null)
  const dragged = useRef(false)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  let order = 0
  for (const line of lines) {
    for (const index of line.cells) {
      if (!winOrder.has(index)) {
        winOrder.set(index, order)
        order += 1
      }
    }
  }

  function canMove(index: number): boolean {
    return !isFreeCell(card, index)
  }

  function finishSwap(from: number | null, to: number | null) {
    if (from === null || to === null || from === to) return
    if (!canMove(from) || !canMove(to)) return
    onSwapCells(from, to)
  }

  function resetDrag() {
    dragFrom.current = null
    pointerStart.current = null
    setDraggingIndex(null)
    setDropIndex(null)
  }

  function handlePointerDown(index: number, event: ReactPointerEvent<HTMLElement>) {
    if (!canMove(index) || event.button !== 0) return
    pointerStart.current = { x: event.clientX, y: event.clientY, index }
    dragged.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const start = pointerStart.current
    if (!start) return
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y)
    if (!dragged.current && distance < 10) return
    dragged.current = true
    dragFrom.current = start.index
    setDraggingIndex(start.index)
    const over = cellIndexFromPoint(event.clientX, event.clientY)
    setDropIndex(over !== null && canMove(over) ? over : null)
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLElement>) {
    const start = pointerStart.current
    if (!start) return
    if (dragged.current) {
      const over = cellIndexFromPoint(event.clientX, event.clientY)
      finishSwap(start.index, over)
    }
    resetDrag()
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
          const movable = !trophy
          const dragClass = `${draggingIndex === index ? ' is-dragging' : ''}${dropIndex === index ? ' is-drop-target' : ''}`

          const sharedProps = {
            'data-cell-index': index,
            draggable: movable,
            onDragStart: (event: ReactDragEvent<HTMLElement>) => {
              if (!movable) {
                event.preventDefault()
                return
              }
              dragFrom.current = index
              dragged.current = true
              setDraggingIndex(index)
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', String(index))
            },
            onDragOver: (event: ReactDragEvent<HTMLElement>) => {
              if (!movable) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDropIndex(index)
            },
            onDrop: (event: ReactDragEvent<HTMLElement>) => {
              event.preventDefault()
              const from = dragFrom.current ?? Number(event.dataTransfer.getData('text/plain'))
              finishSwap(Number.isInteger(from) ? from : null, index)
              resetDrag()
            },
            onDragEnd: () => {
              resetDrag()
            },
            onPointerDown: (event: ReactPointerEvent<HTMLElement>) => handlePointerDown(index, event),
            onPointerMove: handlePointerMove,
            onPointerUp: handlePointerUp,
            onPointerCancel: resetDrag,
          }

          if (mode === 'edit') {
            return (
              <label
                key={index}
                className={`bingo-cell edit-cell ${trophy ? 'is-trophy' : 'is-movable'} ${isWin ? 'is-win' : ''}${dragClass}`}
                {...sharedProps}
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
              className={`bingo-cell play-cell ${isChecked ? 'is-checked' : ''} ${isWin ? 'is-win' : ''} ${trophy ? 'is-trophy' : 'is-movable'} ${isCelebrating ? 'is-celebrating' : ''}${dragClass}`}
              style={isCelebrating ? { animationDelay: `${delay * 70}ms` } : undefined}
              aria-pressed={isChecked}
              aria-label={
                trophy
                  ? 'Kotak tengah Piala Emas, otomatis selesai dan tidak dapat dibatalkan'
                  : `${text || `Kotak ${index + 1}`}${isChecked ? ', sudah ditandai' : ''}`
              }
              onClick={() => {
                if (dragged.current) {
                  dragged.current = false
                  return
                }
                onToggle(index)
              }}
              disabled={trophy}
              {...sharedProps}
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
