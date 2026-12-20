import { useEffect, useMemo, useRef, useState } from 'react'
import { BingoBoard } from './components/BingoBoard'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ControlPanel } from './components/ControlPanel'
import { CompressIcon, EmblemIcon, GamepadIcon, MoonIcon, PencilIcon, ResetIcon, SunIcon } from './components/Icons'
import { LoadBoardModal } from './components/LoadBoardModal'
import {
  bulkTextToCells,
  cellsToBulkText,
  emptyChecked,
  findWinningLines,
  isOddGrid,
  predictionCapacity,
  predictionCompleted,
  resizeCells,
  resizeChecked,
  shuffleCells,
  swapCells,
  swapChecked,
  effectiveChecked,
  winningCellSet,
} from './lib/bingo'
import { isValidBoardCode, readBoardQuery } from './lib/boardCodes'
import { createBoardSnapshot, snapshotsEqual, type BoardSnapshot } from './lib/boardSnapshot'
import { loadBoard, saveBoard, updateBoard, userFacingBoardError } from './lib/boardsApi'
import { copyText } from './lib/clipboard'
import { getCreatorToken } from './lib/creatorToken'
import { getEditToken, setEditToken } from './lib/editTokens'
import { downloadBlob, pngFilename, renderBingoPng } from './lib/png'
import { decodeCard, readSharePayload } from './lib/share'
import { loadState, saveState } from './lib/storage'
import { createStarterCard, starterCells } from './lib/template'
import type { AppMode, GridSize, Theme } from './types'

interface ToastState {
  id: number
  message: string
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function hapticTap() {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(12)
  }
}

function formatSavedAt(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return `Last saved ${date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })}`
}

export default function App() {
  const initial = useMemo(() => loadState(), [])
  const [title, setTitle] = useState(initial.title)
  const [gridSize, setGridSize] = useState<GridSize>(initial.gridSize)
  const [freeCenterPreferred, setFreeCenterPreferred] = useState(initial.freeCenter)
  const freeCenter = freeCenterPreferred && isOddGrid(gridSize)
  const [cells, setCells] = useState(initial.cells)
  const [checked, setChecked] = useState(initial.checked)
  const [mode, setMode] = useState<AppMode>(initial.mode)
  const [theme, setTheme] = useState<Theme>(initial.theme)
  const [boardCode, setBoardCode] = useState(initial.boardCode)
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt)
  const [bulkDraft, setBulkDraft] = useState(() =>
    cellsToBulkText({
      title: initial.title,
      gridSize: initial.gridSize,
      freeCenter: initial.freeCenter,
      cells: initial.cells,
    }),
  )
  const [bulkFocused, setBulkFocused] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [banner, setBanner] = useState<string | null>(() => {
    const queryCode = readBoardQuery()
    if (queryCode !== null && !isValidBoardCode(queryCode)) {
      return 'Invalid board code.'
    }
    return null
  })
  const [celebrate, setCelebrate] = useState(false)
  const [celebratingCells, setCelebratingCells] = useState<Set<number>>(new Set())
  const [resetOpen, setResetOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [newBoardOpen, setNewBoardOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [loadOpen, setLoadOpen] = useState(false)
  const [loadSession, setLoadSession] = useState(0)
  const [loadingBoard, setLoadingBoard] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [pendingLoad, setPendingLoad] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const previousLineIds = useRef<Set<string> | null>(null)
  const [baselineSnapshot, setBaselineSnapshot] = useState<BoardSnapshot>(() =>
    createBoardSnapshot(
      {
        title: initial.title,
        gridSize: initial.gridSize,
        freeCenter: initial.freeCenter,
        cells: initial.cells,
      },
      initial.checked,
    ),
  )
  const savingLock = useRef(false)
  const exportingLock = useRef(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const fullscreenFallback = useRef(false)

  const card = useMemo(
    () => ({ title, gridSize, freeCenter, cells }),
    [title, gridSize, freeCenter, cells],
  )

  const marked = useMemo(() => effectiveChecked(card, checked), [card, checked])
  const lines = useMemo(() => findWinningLines(gridSize, marked), [gridSize, marked])
  const bingoCount = mode === 'play' ? lines.length : 0
  const completedPredictions = predictionCompleted(card, checked)
  const totalPredictions = predictionCapacity(card)
  const progress = totalPredictions === 0 ? 0 : completedPredictions / totalPredictions
  const bulkValue = bulkFocused ? bulkDraft : cellsToBulkText(card)
  const currentSnapshot = useMemo(() => createBoardSnapshot(card, checked), [card, checked])
  const hasUnsavedChanges = !snapshotsEqual(currentSnapshot, baselineSnapshot)
  const saveStatus = boardCode && !hasUnsavedChanges ? 'saved' : 'unsaved'
  const lastSavedLabel = boardCode ? formatSavedAt(updatedAt) : null

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#211D18' : '#FAF5E9')
  }, [theme])

  useEffect(() => {
    saveState({
      title,
      gridSize,
      freeCenter: freeCenterPreferred,
      cells,
      checked,
      mode,
      theme,
      boardCode,
      updatedAt,
    })
  }, [title, gridSize, freeCenterPreferred, cells, checked, mode, theme, boardCode, updatedAt])

  useEffect(() => {
    let cancelled = false
    const queryCode = readBoardQuery()
    if (queryCode !== null) {
      if (!isValidBoardCode(queryCode)) {
        return
      }

      void loadBoard(queryCode)
        .then((shared) => {
          if (cancelled) return
          applyLoadedBoard(shared)
          setToast({ id: Date.now(), message: 'Board loaded successfully.' })
        })
        .catch((error: unknown) => {
          if (cancelled) return
          setBanner(userFacingBoardError(error, 'load'))
        })

      return () => {
        cancelled = true
      }
    }

    const payload = readSharePayload()
    if (!payload) {
      return
    }

    void decodeCard(payload).then((shared) => {
      if (cancelled || !shared) {
        return
      }
      setTitle(shared.title)
      setGridSize(shared.gridSize)
      setFreeCenterPreferred(shared.freeCenter)
      setCells(shared.cells)
      const nextChecked = emptyChecked(shared.gridSize, shared.freeCenter)
      setChecked(nextChecked)
      setMode('play')
      setBoardCode('')
      setUpdatedAt('')
      previousLineIds.current = new Set()
      setBaselineSnapshot(createBoardSnapshot(shared, nextChecked))
      setToast({ id: Date.now(), message: 'Board loaded successfully.' })
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const currentIds = new Set(mode === 'play' ? lines.map((line) => line.id) : [])
    if (previousLineIds.current === null) {
      previousLineIds.current = currentIds
      return
    }
    if (mode !== 'play') {
      previousLineIds.current = currentIds
      return
    }

    const fresh = [...currentIds].filter((id) => !previousLineIds.current?.has(id))
    previousLineIds.current = currentIds
    if (fresh.length === 0) return

    const freshLines = lines.filter((line) => fresh.includes(line.id))
    setCelebratingCells(winningCellSet(freshLines))
    setCelebrate(true)
    setToast({
      id: Date.now(),
      message: currentIds.size === 1 ? 'BINGO! One line is complete.' : `BINGO! ${currentIds.size} lines are complete.`,
    })
    const duration = prefersReducedMotion() ? 700 : 1800
    const timer = window.setTimeout(() => {
      setCelebrate(false)
      setCelebratingCells(new Set())
    }, duration)
    return () => window.clearTimeout(timer)
  }, [lines, mode])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    function onFullscreenChange() {
      if (document.fullscreenElement) {
        fullscreenFallback.current = false
        setFullscreen(true)
        return
      }
      if (!fullscreenFallback.current) {
        setFullscreen(false)
      }
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (!fullscreen && !document.fullscreenElement && !fullscreenFallback.current) return
      event.preventDefault()
      void exitFullscreen()
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('keydown', onKey)
    }
  }, [fullscreen])

  function showToast(message: string) {
    setToast({ id: Date.now(), message })
  }

  function applyLoadedBoard(shared: {
    code: string
    title: string
    gridSize: GridSize
    freeCenter: boolean
    cells: string[]
    checked: boolean[]
    updatedAt: string
  }) {
    const nextChecked = shared.checked.map((value, index) =>
      shared.freeCenter && isOddGrid(shared.gridSize) && index === Math.floor(shared.cells.length / 2)
        ? true
        : Boolean(value),
    )

    setTitle(shared.title)
    setGridSize(shared.gridSize)
    setFreeCenterPreferred(shared.freeCenter)
    setCells(shared.cells)
    setChecked(nextChecked)
    setMode('play')
    setBoardCode(shared.code)
    setUpdatedAt(shared.updatedAt)
    previousLineIds.current = new Set()
    setBaselineSnapshot(
      createBoardSnapshot(
        {
          title: shared.title,
          gridSize: shared.gridSize,
          freeCenter: shared.freeCenter,
          cells: shared.cells,
        },
        nextChecked,
      ),
    )
    const url = new URL(window.location.href)
    url.searchParams.set('board', shared.code)
    url.hash = ''
    window.history.replaceState(null, '', url)
  }

  function switchMode(next: AppMode) {
    setMode(next)
    if (next !== 'play') {
      setCelebrate(false)
      setCelebratingCells(new Set())
    }
  }

  function applyGridSize(next: GridSize) {
    const filler = starterCells(next)
    setGridSize(next)
    setCells((current) => resizeCells(current, next, filler))
    const nextFree = isOddGrid(next) ? freeCenterPreferred : false
    setChecked((current) => resizeChecked(current, next, nextFree))
  }

  function applyFreeCenter(next: boolean) {
    if (!isOddGrid(gridSize)) return
    setFreeCenterPreferred(next)
    setChecked((current) => {
      const copy = [...current]
      copy[Math.floor(copy.length / 2)] = next ? true : copy[Math.floor(copy.length / 2)] ?? false
      return copy
    })
  }

  function handleToggle(index: number) {
    if (mode !== 'play') return
    if (freeCenter && isOddGrid(gridSize) && index === Math.floor((gridSize * gridSize) / 2)) return
    setChecked((current) => {
      const next = current.map((value, i) => (i === index ? !value : value))
      if (next[index]) hapticTap()
      return next
    })
  }

  function handleEditCell(index: number, value: string) {
    setCells((current) => current.map((cell, i) => (i === index ? value : cell)))
  }

  function handleSwapCells(from: number, to: number) {
    if (freeCenter && isOddGrid(gridSize)) {
      const center = Math.floor((gridSize * gridSize) / 2)
      if (from === center || to === center) return
    }
    setCells((current) => swapCells(current, from, to))
    setChecked((current) => swapChecked(current, from, to))
  }

  function handleBulkChange(value: string) {
    setBulkDraft(value)
    setCells(bulkTextToCells(value, card))
  }

  function handleShuffle() {
    setCells(shuffleCells(card))
    showToast('Predictions shuffled.')
  }

  function handleReset() {
    setChecked(emptyChecked(gridSize, freeCenter))
    previousLineIds.current = new Set()
    setResetOpen(false)
    showToast('Board reset.')
  }

  function handleClearAll() {
    setCells(Array.from({ length: gridSize * gridSize }, () => ''))
    setChecked(emptyChecked(gridSize, freeCenter))
    setClearOpen(false)
    showToast('All predictions cleared.')
  }

  function startNewBoard() {
    const starter = createStarterCard()
    const nextChecked = emptyChecked(starter.gridSize, starter.freeCenter)
    setTitle(starter.title)
    setGridSize(starter.gridSize)
    setFreeCenterPreferred(starter.freeCenter)
    setCells(starter.cells)
    setChecked(nextChecked)
    setMode('play')
    setBoardCode('')
    setUpdatedAt('')
    previousLineIds.current = new Set()
    setBaselineSnapshot(createBoardSnapshot(starter, nextChecked))
    setNewBoardOpen(false)
    const url = new URL(window.location.href)
    url.searchParams.delete('board')
    url.hash = ''
    window.history.replaceState(null, '', url)
    showToast('New board started.')
  }

  async function handleCopyCode() {
    if (!boardCode) return
    const ok = await copyText(boardCode)
    showToast(ok ? 'Board code copied to clipboard.' : 'Failed to copy the board code.')
  }

  async function handleDownloadPng() {
    if (exportingLock.current) return
    exportingLock.current = true
    setExporting(true)
    try {
      const blob = await renderBingoPng(card, checked, mode === 'play' ? lines : [], theme, {
        completed: completedPredictions,
        total: totalPredictions,
        bingos: bingoCount,
      })
      downloadBlob(blob, pngFilename(title))
      showToast('Image exported successfully.')
    } catch {
      showToast('Failed to export the image.')
    } finally {
      exportingLock.current = false
      setExporting(false)
    }
  }

  async function handleSaveBoard() {
    if (savingLock.current) return
    if (gridSize !== 5 || !freeCenter || cells.length !== 25) {
      showToast('Save Board needs a 5×5 card with the Golden Trophy center tile.')
      return
    }

    savingLock.current = true
    setSaving(true)
    try {
      const payload = {
        version: 1 as const,
        title,
        gridSize: 5 as const,
        freeCenter: true as const,
        cells,
        checked,
        creatorToken: getCreatorToken(),
        expectedUpdatedAt: boardCode && updatedAt ? updatedAt : undefined,
      }

      if (boardCode) {
        const result = await updateBoard(boardCode, payload, getEditToken(boardCode))
        setUpdatedAt(result.updatedAt)
        setBaselineSnapshot(createBoardSnapshot(card, checked))
        showToast('Changes saved successfully.')
      } else {
        const result = await saveBoard(payload)
        if (result.editToken) setEditToken(result.code, result.editToken)
        setBoardCode(result.code)
        setUpdatedAt(result.updatedAt)
        setBaselineSnapshot(createBoardSnapshot(card, checked))
        const url = new URL(window.location.href)
        url.searchParams.set('board', result.code)
        window.history.replaceState(null, '', url)
        showToast('Board saved successfully.')
      }
    } catch (error) {
      showToast(userFacingBoardError(error, 'save'))
    } finally {
      savingLock.current = false
      setSaving(false)
    }
  }

  async function executeLoad(code: string) {
    setLoadingBoard(true)
    setLoadError(null)
    try {
      const shared = await loadBoard(code)
      applyLoadedBoard(shared)
      setLoadOpen(false)
      setReplaceOpen(false)
      setPendingLoad(null)
      showToast('Board loaded successfully.')
    } catch (error) {
      setLoadError(userFacingBoardError(error, 'load'))
      setReplaceOpen(false)
      setPendingLoad(null)
      setLoadOpen(true)
    } finally {
      setLoadingBoard(false)
    }
  }

  function handleLoadRequest(code: string) {
    if (hasUnsavedChanges) {
      setPendingLoad(code)
      setReplaceOpen(true)
      return
    }
    void executeLoad(code)
  }

  async function enterFullscreen() {
    const node = shellRef.current
    try {
      if (node && typeof node.requestFullscreen === 'function') {
        await node.requestFullscreen()
        fullscreenFallback.current = false
        setFullscreen(true)
        return
      }
    } catch {
      // Fall through to the in-page overlay when the Fullscreen API is blocked.
    }
    fullscreenFallback.current = true
    setFullscreen(true)
  }

  async function exitFullscreen() {
    fullscreenFallback.current = false
    setFullscreen(false)
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch {
        // Overlay state is already cleared.
      }
    }
  }

  return (
    <div
      ref={shellRef}
      className={`app-shell ${celebrate ? 'is-celebrating' : ''} ${fullscreen ? 'is-fullscreen' : ''}`}
    >
      {fullscreen ? (
        <div className="fullscreen-bar">
          <button type="button" className="btn secondary compact-btn" onClick={() => void exitFullscreen()}>
            <CompressIcon className="btn-icon" />
            Exit Fullscreen
          </button>
        </div>
      ) : (
        <>
          <header className="topbar">
            <div className="brand">
              <span className="brand-emblem" aria-hidden="true">
                <EmblemIcon />
              </span>
              <h1>Prediction Bingo</h1>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </header>
          <div className="header-rule" aria-hidden="true" />
        </>
      )}

      {banner && !fullscreen ? (
        <div className="error-banner" role="alert">
          <p>{banner}</p>
          <button type="button" className="banner-dismiss" onClick={() => setBanner(null)}>
            Close
          </button>
        </div>
      ) : null}

      <main className="layout">
        {fullscreen ? null : (
          <ControlPanel
            title={title}
            onTitleChange={setTitle}
            completedPredictions={completedPredictions}
            totalPredictions={totalPredictions}
            progress={progress}
            bingoCount={bingoCount}
            celebrate={celebrate}
            boardCode={boardCode}
            saveStatus={saveStatus}
            lastSavedLabel={lastSavedLabel}
            saving={saving}
            loadingBoard={loadingBoard}
            exporting={exporting}
            mode={mode}
            gridSize={gridSize}
            freeCenter={freeCenter}
            bulkValue={bulkValue}
            onCopyCode={() => void handleCopyCode()}
            onSave={() => void handleSaveBoard()}
            onLoad={() => {
              setLoadError(null)
              setLoadSession((current) => current + 1)
              setLoadOpen(true)
            }}
            onExport={() => void handleDownloadPng()}
            onFullscreen={() => void enterFullscreen()}
            onSwitchMode={switchMode}
            onShuffle={handleShuffle}
            onReset={() => setResetOpen(true)}
            onNewBoard={() => {
              if (hasUnsavedChanges || boardCode) {
                setNewBoardOpen(true)
                return
              }
              startNewBoard()
            }}
            onGridSize={applyGridSize}
            onFreeCenter={applyFreeCenter}
            onBulkFocus={() => {
              setBulkDraft(cellsToBulkText(card))
              setBulkFocused(true)
            }}
            onBulkBlur={() => setBulkFocused(false)}
            onBulkChange={handleBulkChange}
            onClearAll={() => setClearOpen(true)}
          />
        )}

        <section className="board-column">
          <BingoBoard
            card={card}
            checked={checked}
            mode={mode}
            lines={mode === 'play' ? lines : []}
            celebratingCells={mode === 'play' ? celebratingCells : undefined}
            onToggle={handleToggle}
            onEditCell={handleEditCell}
            onSwapCells={handleSwapCells}
          />
        </section>
      </main>

      {fullscreen ? null : (
        <nav className="bottom-nav" aria-label="Main navigation">
          <button type="button" className={`nav-item ${mode === 'play' ? 'is-active' : ''}`} onClick={() => switchMode('play')}>
            <GamepadIcon />
            <span>Play</span>
          </button>
          <button type="button" className={`nav-item ${mode === 'edit' ? 'is-active' : ''}`} onClick={() => switchMode('edit')}>
            <PencilIcon />
            <span>Edit</span>
          </button>
          <button type="button" className="nav-item" onClick={() => setResetOpen(true)}>
            <ResetIcon />
            <span>Reset Board</span>
          </button>
        </nav>
      )}

      {celebrate ? (
        <>
          <div className="confetti" aria-hidden="true" />
          <div className="bingo-banner" role="status">
            BINGO!
          </div>
        </>
      ) : null}
      {toast ? (
        <div className="toast" role="status">
          {toast.message}
        </div>
      ) : null}

      <LoadBoardModal
        key={loadSession}
        open={loadOpen && !replaceOpen}
        loading={loadingBoard}
        error={loadError}
        onLoad={handleLoadRequest}
        onCancel={() => {
          if (loadingBoard) return
          setLoadOpen(false)
          setLoadError(null)
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset Board"
        message="All prediction marks will be cleared. The Golden Trophy center cell stays completed."
        confirmLabel="Reset Board"
        destructive
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
      <ConfirmDialog
        open={clearOpen}
        title="Clear all predictions?"
        message="Every prediction will be emptied. This cannot be undone."
        confirmLabel="Clear All"
        destructive
        onConfirm={handleClearAll}
        onCancel={() => setClearOpen(false)}
      />
      <ConfirmDialog
        open={newBoardOpen}
        title="Start a new board?"
        message="This clears the current board code and starts a fresh Prediction Bingo board."
        confirmLabel="New Board"
        cancelLabel="Cancel"
        onConfirm={startNewBoard}
        onCancel={() => setNewBoardOpen(false)}
      />
      <ConfirmDialog
        open={replaceOpen}
        title="Replace current board?"
        message="You have unsaved changes. Loading another board will replace the current board."
        confirmLabel="Load Board"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (!pendingLoad) return
          void executeLoad(pendingLoad)
        }}
        onCancel={() => {
          setReplaceOpen(false)
          setPendingLoad(null)
        }}
      />
    </div>
  )
}
