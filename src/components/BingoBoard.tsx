import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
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

interface DragPreview {
  index: number
  width: number
  height: number
  x: number
  y: number
  text: string
  checked: boolean
  win: boolean
}

interface PointerSession {
  pointerId: number
  pointerType: string
  index: number
  startX: number
  startY: number
  lastX: number
  lastY: number
  offsetX: number
  offsetY: number
  width: number
  height: number
  source: HTMLElement
  longPressTimer: number | null
  active: boolean
}

const TOUCH_LONG_PRESS_MS = 210
const TOUCH_CANCEL_PX = 10
const MOUSE_DRAG_PX = 6
const EDIT_EDGE_PX = 16

function maxFontForGrid(size: BingoCard['gridSize']): number {
  if (size === 3) return 22
  if (size === 4) return 18
  return 15
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isTouchPointer(pointerType: string): boolean {
  return pointerType === 'touch' || pointerType === 'pen'
}

function cellIndexFromPoint(x: number, y: number): number | null {
  const node = document.elementFromPoint(x, y)
  const cell = node instanceof Element ? node.closest('[data-cell-index]') : null
  if (!(cell instanceof HTMLElement)) return null
  const index = Number(cell.dataset.cellIndex)
  return Number.isInteger(index) ? index : null
}

function isEditDragOrigin(event: ReactPointerEvent<HTMLElement>, cell: HTMLElement): boolean {
  const target = event.target
  if (!(target instanceof Element)) return false
  if (target.closest('.cell-drag-grip')) return true
  if (!target.closest('textarea')) return true

  const rect = cell.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  return x <= EDIT_EDGE_PX || y <= EDIT_EDGE_PX || rect.width - x <= EDIT_EDGE_PX || rect.height - y <= EDIT_EDGE_PX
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

function DragGrip() {
  return (
    <span className="cell-drag-grip" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
      <span />
    </span>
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
  onSwapCells,
}: BingoBoardProps) {
  const marked = effectiveChecked(card, checked)
  const winners = winningCellSet(lines)
  const maxPx = maxFontForGrid(card.gridSize)
  const winOrder = new Map<number, number>()
  const boardRef = useRef<HTMLDivElement>(null)
  const floatRef = useRef<HTMLDivElement>(null)
  const sessionRef = useRef<PointerSession | null>(null)
  const suppressClickRef = useRef(false)
  const dropIndexRef = useRef<number | null>(null)
  const floatPosRef = useRef({ x: 0, y: 0 })
  const preventScrollRef = useRef<((event: TouchEvent) => void) | null>(null)
  const cardRef = useRef(card)
  const modeRef = useRef(mode)
  const markedRef = useRef(marked)
  const winnersRef = useRef(winners)
  const onSwapCellsRef = useRef(onSwapCells)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [preview, setPreview] = useState<DragPreview | null>(null)
  const reducedMotion = typeof window !== 'undefined' && prefersReducedMotion()
  let order = 0
  for (const line of lines) {
    for (const index of line.cells) {
      if (!winOrder.has(index)) {
        winOrder.set(index, order)
        order += 1
      }
    }
  }

  useEffect(() => {
    cardRef.current = card
    modeRef.current = mode
    markedRef.current = marked
    winnersRef.current = winners
    onSwapCellsRef.current = onSwapCells
  })

  function canMove(index: number): boolean {
    return !isFreeCell(cardRef.current, index)
  }

  function applyFloatTransform() {
    const node = floatRef.current
    if (!node) return
    const scale = prefersReducedMotion() ? 1 : 1.07
    const { x, y } = floatPosRef.current
    node.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
  }

  function updateDropTarget(x: number, y: number, from: number) {
    const over = cellIndexFromPoint(x, y)
    const next = over !== null && over !== from && canMove(over) ? over : null
    if (dropIndexRef.current === next) return
    dropIndexRef.current = next
    setDropIndex(next)
  }

  function stopScrollLock() {
    const preventScroll = preventScrollRef.current
    if (preventScroll) {
      window.removeEventListener('touchmove', preventScroll)
      preventScrollRef.current = null
    }
    boardRef.current?.classList.remove('is-tile-dragging')
    document.body.classList.remove('is-tile-dragging')
  }

  function startScrollLock() {
    if (preventScrollRef.current) return
    const preventScroll = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    preventScrollRef.current = preventScroll
    window.addEventListener('touchmove', preventScroll, { passive: false })
    boardRef.current?.classList.add('is-tile-dragging')
    document.body.classList.add('is-tile-dragging')
  }

  function clearSession() {
    const session = sessionRef.current
    if (session?.longPressTimer != null) {
      window.clearTimeout(session.longPressTimer)
    }
    sessionRef.current = null
    dropIndexRef.current = null
    stopScrollLock()
    setDraggingIndex(null)
    setDropIndex(null)
    setPreview(null)
  }

  function activateDrag(session: PointerSession) {
    if (session.active) return
    session.active = true
    if (session.longPressTimer != null) {
      window.clearTimeout(session.longPressTimer)
      session.longPressTimer = null
    }

    const rect = session.source.getBoundingClientRect()
    session.width = rect.width
    session.height = rect.height
    session.offsetX = session.startX - rect.left
    session.offsetY = session.startY - rect.top
    floatPosRef.current = {
      x: session.lastX - session.offsetX,
      y: session.lastY - session.offsetY,
    }

    try {
      session.source.setPointerCapture(session.pointerId)
    } catch {
      // Capture is best-effort; window listeners still track the pointer.
    }

    if (isTouchPointer(session.pointerType)) {
      navigator.vibrate?.(15)
    }

    startScrollLock()
    suppressClickRef.current = true
    const currentCard = cardRef.current
    const currentMode = modeRef.current
    setDraggingIndex(session.index)
    setPreview({
      index: session.index,
      width: rect.width,
      height: rect.height,
      x: floatPosRef.current.x,
      y: floatPosRef.current.y,
      text:
        currentMode === 'edit'
          ? (currentCard.cells[session.index] ?? '')
          : displayText(currentCard, session.index) || '—',
      checked: markedRef.current[session.index] ?? false,
      win: winnersRef.current.has(session.index),
    })
    updateDropTarget(session.lastX, session.lastY, session.index)
  }

  useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      const session = sessionRef.current
      if (!session || event.pointerId !== session.pointerId) return

      session.lastX = event.clientX
      session.lastY = event.clientY
      const distance = Math.hypot(event.clientX - session.startX, event.clientY - session.startY)

      if (!session.active) {
        if (isTouchPointer(session.pointerType)) {
          if (distance > TOUCH_CANCEL_PX && session.longPressTimer != null) {
            window.clearTimeout(session.longPressTimer)
            session.longPressTimer = null
            sessionRef.current = null
          }
          return
        }

        if (distance > MOUSE_DRAG_PX) {
          activateDrag(session)
        } else {
          return
        }
      }

      if (event.cancelable) event.preventDefault()
      floatPosRef.current = {
        x: event.clientX - session.offsetX,
        y: event.clientY - session.offsetY,
      }
      applyFloatTransform()
      updateDropTarget(event.clientX, event.clientY, session.index)
    }

    function finishPointer(event: PointerEvent, commit: boolean) {
      const session = sessionRef.current
      if (!session || event.pointerId !== session.pointerId) return

      if (session.active) {
        if (commit) {
          const over = cellIndexFromPoint(event.clientX, event.clientY)
          if (over !== null && over !== session.index && canMove(session.index) && canMove(over)) {
            onSwapCellsRef.current(session.index, over)
          }
        }
        suppressClickRef.current = true
      }

      clearSession()
    }

    function onPointerUp(event: PointerEvent) {
      finishPointer(event, true)
    }

    function onPointerCancel(event: PointerEvent) {
      finishPointer(event, false)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      stopScrollLock()
      const session = sessionRef.current
      if (session?.longPressTimer != null) window.clearTimeout(session.longPressTimer)
    }
  }, [])

  useLayoutEffect(() => {
    applyFloatTransform()
  }, [preview, dropIndex, draggingIndex])

  function handlePointerDown(index: number, event: ReactPointerEvent<HTMLElement>) {
    if (!canMove(index) || event.button !== 0) return
    if (mode === 'edit' && !isEditDragOrigin(event, event.currentTarget)) return

    const source = event.currentTarget
    const rect = source.getBoundingClientRect()
    const session: PointerSession = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      index,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      source,
      longPressTimer: null,
      active: false,
    }

    if (sessionRef.current?.longPressTimer != null) {
      window.clearTimeout(sessionRef.current.longPressTimer)
    }
    sessionRef.current = session
    suppressClickRef.current = false

    if (isTouchPointer(event.pointerType)) {
      session.longPressTimer = window.setTimeout(() => {
        const current = sessionRef.current
        if (!current || current.pointerId !== session.pointerId || current.active) return
        const distance = Math.hypot(current.lastX - current.startX, current.lastY - current.startY)
        if (distance > TOUCH_CANCEL_PX) return
        activateDrag(current)
      }, TOUCH_LONG_PRESS_MS)
    }
  }

  const previewScale = reducedMotion ? 1 : 1.07

  return (
    <div className="board-shell">
      <div
        ref={boardRef}
        className={`bingo-board grid-${card.gridSize}${draggingIndex !== null ? ' is-tile-dragging' : ''}`}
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
          const dragClass = `${draggingIndex === index ? ' is-drag-source' : ''}${dropIndex === index ? ' is-drop-target' : ''}`

          if (mode === 'edit') {
            return (
              <label
                key={index}
                data-cell-index={index}
                className={`bingo-cell edit-cell ${trophy ? 'is-trophy' : 'is-movable'} ${isWin ? 'is-win' : ''}${dragClass}`}
                onPointerDown={trophy ? undefined : (event) => handlePointerDown(index, event)}
              >
                <span className="sr-only">
                  {trophy ? 'Kotak tengah Piala Emas, otomatis selesai dan tidak dapat diedit' : `Kotak ${index + 1}`}
                </span>
                {trophy ? (
                  <GoldenTrophy className="trophy-mark" />
                ) : (
                  <>
                    <DragGrip />
                    <FittedTextarea
                      value={card.cells[index] ?? ''}
                      placeholder={`Prediksi ${index + 1}`}
                      maxPx={maxPx}
                      onChange={(value) => onEditCell(index, value)}
                    />
                  </>
                )}
              </label>
            )
          }

          return (
            <button
              key={index}
              type="button"
              data-cell-index={index}
              className={`bingo-cell play-cell ${isChecked ? 'is-checked' : ''} ${isWin ? 'is-win' : ''} ${trophy ? 'is-trophy' : 'is-movable'} ${isCelebrating ? 'is-celebrating' : ''}${dragClass}`}
              style={isCelebrating ? { animationDelay: `${delay * 70}ms` } : undefined}
              aria-pressed={isChecked}
              aria-label={
                trophy
                  ? 'Kotak tengah Piala Emas, otomatis selesai dan tidak dapat dibatalkan'
                  : `${text || `Kotak ${index + 1}`}${isChecked ? ', sudah ditandai' : ''}`
              }
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false
                  return
                }
                onToggle(index)
              }}
              onPointerDown={trophy ? undefined : (event) => handlePointerDown(index, event)}
              onContextMenu={trophy ? undefined : (event) => event.preventDefault()}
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
      {preview ? (
        <div
          ref={floatRef}
          className={`bingo-cell play-cell drag-float ${preview.checked ? 'is-checked' : ''} ${preview.win ? 'is-win' : ''}`}
          style={{
            width: preview.width,
            height: preview.height,
            transform: `translate3d(${preview.x}px, ${preview.y}px, 0) scale(${previewScale})`,
          }}
          aria-hidden="true"
        >
          {preview.checked ? (
            <span className="stamp" aria-hidden="true">
              <CheckIcon />
            </span>
          ) : null}
          <FittedText
            text={preview.text || '—'}
            className="cell-label"
            maxPx={maxPx}
            fitKey={preview.checked ? 'checked' : 'open'}
          />
        </div>
      ) : null}
    </div>
  )
}
