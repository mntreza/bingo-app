import { useEffect, useMemo, useRef, useState } from 'react'
import { BingoBoard } from './components/BingoBoard'
import { ConfirmDialog } from './components/ConfirmDialog'
import {
  DownloadIcon,
  EmblemIcon,
  GamepadIcon,
  LinkIcon,
  MoonIcon,
  PencilIcon,
  ResetIcon,
  ShuffleIcon,
  SunIcon,
  TrophyIcon,
} from './components/Icons'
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
  effectiveChecked,
  winningCellSet,
} from './lib/bingo'
import { copyText } from './lib/clipboard'
import { downloadBlob, pngFilename, renderBingoPng } from './lib/png'
import { buildShareUrl, decodeCard, readSharePayload } from './lib/share'
import { loadState, saveState } from './lib/storage'
import { starterCells } from './lib/template'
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
  const [celebrate, setCelebrate] = useState(false)
  const [celebratingCells, setCelebratingCells] = useState<Set<number>>(new Set())
  const [resetOpen, setResetOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const previousLineIds = useRef<Set<string> | null>(null)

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

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#211D18' : '#FAF5E9')
  }, [theme])

  useEffect(() => {
    saveState({ title, gridSize, freeCenter: freeCenterPreferred, cells, checked, mode, theme })
  }, [title, gridSize, freeCenterPreferred, cells, checked, mode, theme])

  useEffect(() => {
    let cancelled = false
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
      setChecked(emptyChecked(shared.gridSize, shared.freeCenter))
      setMode('play')
      previousLineIds.current = new Set()
      setToast({ id: Date.now(), message: 'Kartu dari tautan dimuat. Silakan main atau acak urutannya.' })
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
      message: currentIds.size === 1 ? 'BINGO! Satu garis lengkap.' : `BINGO! ${currentIds.size} garis lengkap.`,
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

  function showToast(message: string) {
    setToast({ id: Date.now(), message })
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

  function handleBulkChange(value: string) {
    setBulkDraft(value)
    setCells(bulkTextToCells(value, card))
  }

  function handleShuffle() {
    setCells(shuffleCells(card))
    showToast('Posisi prediksi sudah diacak.')
  }

  function handleReset() {
    setChecked(emptyChecked(gridSize, freeCenter))
    previousLineIds.current = new Set()
    setResetOpen(false)
    showToast('Semua tanda sudah direset.')
  }

  function handleClearAll() {
    setCells(Array.from({ length: gridSize * gridSize }, () => ''))
    setChecked(emptyChecked(gridSize, freeCenter))
    setClearOpen(false)
    showToast('Semua prediksi dikosongkan.')
  }

  async function handleCopyLink() {
    const url = await buildShareUrl(card)
    window.history.replaceState(null, '', url)
    const ok = await copyText(url)
    showToast(ok ? 'Link kartu berhasil disalin.' : 'Gagal menyalin. Salin URL dari address bar.')
  }

  async function handleDownloadPng() {
    try {
      const blob = await renderBingoPng(card, checked, mode === 'play' ? lines : [], theme)
      downloadBlob(blob, pngFilename(title))
      showToast('PNG kartu bingo sedang diunduh.')
    } catch {
      showToast('Gagal membuat PNG. Coba lagi di browser ini.')
    }
  }

  return (
    <div className={`app-shell ${celebrate ? 'is-celebrating' : ''}`}>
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
          aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </header>
      <div className="header-rule" aria-hidden="true" />

      <main className="layout">
        <section className="board-column">
          <div className="card-heading">
            <h2 className="board-title">{title.trim() || 'Kartu tanpa judul'}</h2>
            {mode === 'play' ? (
              <div className="stats-block">
                <div className="stats-row">
                  <p>
                    Predictions: {completedPredictions}/{totalPredictions}
                  </p>
                  <p className={`bingo-stat ${bingoCount > 0 ? 'is-hot' : ''} ${celebrate ? 'is-bump' : ''}`} aria-live="polite">
                    <TrophyIcon className="stat-trophy" />
                    Bingo: {bingoCount}
                  </p>
                </div>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={totalPredictions}
                  aria-valuenow={completedPredictions}
                  aria-label="Progres prediksi"
                >
                  <span className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
              </div>
            ) : (
              <p className="edit-kicker">Edit setiap kotak, atau tempel daftar prediksi.</p>
            )}
          </div>

          <BingoBoard
            card={card}
            checked={checked}
            mode={mode}
            lines={mode === 'play' ? lines : []}
            celebratingCells={mode === 'play' ? celebratingCells : undefined}
            onToggle={handleToggle}
            onEditCell={handleEditCell}
          />

          {mode === 'play' ? <p className="hint">Ketuk kotak saat prediksi terjadi.</p> : null}

          <div className="toolbar" role="toolbar" aria-label="Aksi kartu">
            <button type="button" className={`btn ${mode === 'play' ? 'primary' : 'secondary'} desktop-only`} onClick={() => switchMode('play')}>
              <GamepadIcon className="btn-icon" />
              Main
            </button>
            <button type="button" className={`btn ${mode === 'edit' ? 'primary' : 'secondary'} desktop-only`} onClick={() => switchMode('edit')}>
              <PencilIcon className="btn-icon" />
              Edit Kartu
            </button>
            <button type="button" className="btn secondary" onClick={handleShuffle}>
              <ShuffleIcon className="btn-icon" />
              Acak
            </button>
            <button type="button" className="btn secondary" onClick={() => void handleCopyLink()}>
              <LinkIcon className="btn-icon" />
              Salin Link
            </button>
            <button type="button" className="btn secondary" onClick={() => void handleDownloadPng()}>
              <DownloadIcon className="btn-icon" />
              PNG
            </button>
            <button type="button" className="btn danger desktop-only" onClick={() => setResetOpen(true)}>
              <ResetIcon className="btn-icon" />
              Reset
            </button>
          </div>
        </section>

        {mode === 'edit' ? (
          <aside className="panel">
            <div className="editor-stack">
              <label className="field">
                <span>Judul Bingo</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Nama video, livestream, atau acara"
                />
              </label>

              <fieldset className="field">
                <legend>Ukuran Grid</legend>
                <div className="chip-row">
                  {([3, 4, 5] as GridSize[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`btn chip ${gridSize === size ? 'primary' : 'secondary'}`}
                      onClick={() => applyGridSize(size)}
                    >
                      {size}×{size}
                    </button>
                  ))}
                </div>
              </fieldset>

              <label className={`toggle ${!isOddGrid(gridSize) ? 'is-disabled' : ''}`}>
                <input
                  type="checkbox"
                  checked={freeCenter && isOddGrid(gridSize)}
                  disabled={!isOddGrid(gridSize)}
                  onChange={(event) => applyFreeCenter(event.target.checked)}
                />
                <span>Piala Emas di kotak tengah</span>
              </label>

              <label className="field">
                <span>Prediksi massal (satu baris = satu kotak)</span>
                <textarea
                  className="bulk-input"
                  value={bulkValue}
                  onFocus={() => {
                    setBulkDraft(cellsToBulkText(card))
                    setBulkFocused(true)
                  }}
                  onBlur={() => setBulkFocused(false)}
                  onChange={(event) => handleBulkChange(event.target.value)}
                  rows={gridSize * gridSize}
                  placeholder="Tulis satu prediksi per baris. Baris kotak tengah dikosongkan."
                />
              </label>

              <div className="editor-actions">
                <button type="button" className="btn primary" onClick={() => switchMode('play')}>
                  Simpan & Main
                </button>
                <button type="button" className="btn danger" onClick={() => setClearOpen(true)}>
                  Hapus Semua
                </button>
              </div>
            </div>
          </aside>
        ) : null}
      </main>

      <nav className="bottom-nav" aria-label="Navigasi utama">
        <button type="button" className={`nav-item ${mode === 'play' ? 'is-active' : ''}`} onClick={() => switchMode('play')}>
          <GamepadIcon />
          <span>Main</span>
        </button>
        <button type="button" className={`nav-item ${mode === 'edit' ? 'is-active' : ''}`} onClick={() => switchMode('edit')}>
          <PencilIcon />
          <span>Edit Kartu</span>
        </button>
        <button type="button" className="nav-item" onClick={() => setResetOpen(true)}>
          <ResetIcon />
          <span>Reset</span>
        </button>
      </nav>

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

      <ConfirmDialog
        open={resetOpen}
        title="Reset progres?"
        message="Semua tanda pada kartu akan dihapus. Piala Emas di tengah tetap selesai."
        confirmLabel="Reset"
        destructive
        onConfirm={handleReset}
        onCancel={() => setResetOpen(false)}
      />
      <ConfirmDialog
        open={clearOpen}
        title="Hapus semua prediksi?"
        message="Seluruh teks prediksi akan dikosongkan. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus Semua"
        destructive
        onConfirm={handleClearAll}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  )
}
