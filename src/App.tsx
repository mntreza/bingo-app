import { useEffect, useMemo, useRef, useState } from 'react'
import { BingoBoard } from './components/BingoBoard'
import {
  bulkTextToCells,
  cellsToBulkText,
  emptyChecked,
  findWinningLines,
  isOddGrid,
  resizeCells,
  resizeChecked,
  shuffleCells,
  effectiveChecked,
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
  const previousBingo = useRef(0)

  const card = useMemo(
    () => ({ title, gridSize, freeCenter, cells }),
    [title, gridSize, freeCenter, cells],
  )

  const marked = useMemo(() => effectiveChecked(card, checked), [card, checked])
  const lines = useMemo(() => findWinningLines(gridSize, marked), [gridSize, marked])
  const bingoCount = mode === 'play' ? lines.length : 0
  const bulkValue = bulkFocused ? bulkDraft : cellsToBulkText(card)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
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
      setToast({ id: Date.now(), message: 'Kartu dari tautan dimuat. Silakan main atau acak urutannya.' })
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (mode !== 'play') {
      previousBingo.current = bingoCount
      return
    }
    if (bingoCount > previousBingo.current) {
      setCelebrate(true)
      setToast({
        id: Date.now(),
        message: bingoCount === 1 ? 'BINGO! Satu garis lengkap.' : `BINGO! ${bingoCount} garis lengkap.`,
      })
      const timer = window.setTimeout(() => setCelebrate(false), 1600)
      previousBingo.current = bingoCount
      return () => window.clearTimeout(timer)
    }
    previousBingo.current = bingoCount
  }, [bingoCount, mode])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  function showToast(message: string) {
    setToast({ id: Date.now(), message })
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
    setChecked((current) => current.map((value, i) => (i === index ? !value : value)))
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
    previousBingo.current = 0
    showToast('Semua tanda sudah direset.')
  }

  function handleClearAll() {
    setCells(Array.from({ length: gridSize * gridSize }, () => ''))
    setChecked(emptyChecked(gridSize, freeCenter))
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
        <div>
          <p className="eyebrow">Prediction Bingo Maker</p>
          <h1>Bingo Prediksi</h1>
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        >
          {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
        </button>
      </header>

      <main className="layout">
        <section className="board-column">
          <div className="status-row">
            <div>
              <p className="board-kicker">{mode === 'play' ? 'Mode Main' : 'Edit Kartu'}</p>
              <h2 className="board-title">{title.trim() || 'Kartu tanpa judul'}</h2>
            </div>
            <div className={`bingo-badge ${bingoCount > 0 ? 'is-hot' : ''}`} aria-live="polite">
              <span>BINGO</span>
              <strong>{bingoCount}</strong>
            </div>
          </div>

          <BingoBoard
            card={card}
            checked={checked}
            mode={mode}
            lines={mode === 'play' ? lines : []}
            onToggle={handleToggle}
            onEditCell={handleEditCell}
          />

          <p className="hint">
            {mode === 'play'
              ? 'Ketuk kotak saat prediksinya terjadi. Garis penuh otomatis dihitung sebagai BINGO.'
              : 'Isi tiap kotak, atau tempel daftar prediksi di panel editor.'}
          </p>
        </section>

        <aside className="panel">
          <div className="mode-switch" role="tablist" aria-label="Mode aplikasi">
            <button
              type="button"
              className={`btn ${mode === 'play' ? 'primary' : 'ghost'}`}
              onClick={() => setMode('play')}
            >
              Mode Main
            </button>
            <button
              type="button"
              className={`btn ${mode === 'edit' ? 'primary' : 'ghost'}`}
              onClick={() => setMode('edit')}
            >
              Edit Kartu
            </button>
          </div>

          {mode === 'edit' ? (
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
                      className={`btn chip ${gridSize === size ? 'primary' : 'ghost'}`}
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
                <span>Kotak Tengah FREE</span>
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
                  placeholder="Tulis satu prediksi per baris"
                />
              </label>

              <button type="button" className="btn ghost" onClick={handleClearAll}>
                Hapus Semua
              </button>
            </div>
          ) : (
            <p className="play-copy">
              Tandai prediksi yang terjadi selama nonton. Progres tersimpan otomatis di perangkat ini.
            </p>
          )}

          <div className="action-grid">
            <button type="button" className="btn primary" onClick={handleShuffle}>
              Acak
            </button>
            <button type="button" className="btn ghost" onClick={handleReset}>
              Reset
            </button>
            <button type="button" className="btn ghost" onClick={() => void handleCopyLink()}>
              Salin Link
            </button>
            <button type="button" className="btn ghost" onClick={() => void handleDownloadPng()}>
              Download PNG
            </button>
          </div>
        </aside>
      </main>

      {celebrate ? <div className="confetti" aria-hidden="true" /> : null}
      {toast ? (
        <div className="toast" role="status">
          {toast.message}
        </div>
      ) : null}
    </div>
  )
}
