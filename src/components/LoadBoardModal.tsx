import { useEffect, useId, useRef, useState } from 'react'
import { isValidBoardCode, normalizeBoardCodeInput } from '../lib/boardCodes'

export type LoadProgressMode = 'fresh' | 'resume'

interface LoadBoardModalProps {
  open: boolean
  loading: boolean
  error: string | null
  onLoad: (code: string, mode: LoadProgressMode) => void
  onCancel: () => void
}

export function LoadBoardModal({ open, loading, error, onLoad, onCancel }: LoadBoardModalProps) {
  const titleId = useId()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<LoadProgressMode>('fresh')
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) {
        event.preventDefault()
        onCancel()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, loading, onCancel])

  if (!open) return null

  function handleSubmit() {
    const normalized = normalizeBoardCodeInput(code)
    setCode(normalized)
    if (!isValidBoardCode(normalized)) {
      setLocalError('Board codes must be 8 characters using A–Z and 2–9, excluding O, 0, I, and 1.')
      return
    }
    setLocalError(null)
    onLoad(normalized, mode)
  }

  const shownError = localError || error

  return (
    <div className="dialog-backdrop" onClick={loading ? undefined : onCancel}>
      <div
        className="dialog board-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="dialog-title">
          Load Bingo Board
        </h2>
        <label className="field board-code-field" htmlFor={inputId}>
          <span>Board code</span>
          <input
            ref={inputRef}
            id={inputId}
            value={code}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={16}
            placeholder="B7K9X2MA"
            onChange={(event) => {
              setCode(normalizeBoardCodeInput(event.target.value))
              setLocalError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleSubmit()
              }
            }}
          />
        </label>

        <fieldset className="load-mode-fieldset">
          <legend>Loading option</legend>
          <label className={`load-mode ${mode === 'fresh' ? 'is-selected' : ''}`}>
            <input
              type="radio"
              name="load-mode"
              checked={mode === 'fresh'}
              onChange={() => setMode('fresh')}
            />
            <span>
              <strong>Start Fresh</strong>
              <small>Load the saved arrangement and reset prediction statuses.</small>
            </span>
          </label>
          <label className={`load-mode ${mode === 'resume' ? 'is-selected' : ''}`}>
            <input
              type="radio"
              name="load-mode"
              checked={mode === 'resume'}
              onChange={() => setMode('resume')}
            />
            <span>
              <strong>Resume Progress</strong>
              <small>Restore the saved arrangement and prediction completion statuses.</small>
            </span>
          </label>
        </fieldset>

        {shownError ? (
          <p className="dialog-error" role="alert">
            {shownError}
          </p>
        ) : null}

        <div className="dialog-actions">
          <button type="button" className="btn secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={handleSubmit} disabled={loading}>
            {loading ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {loading ? 'Loading…' : 'Load Board'}
          </button>
        </div>
      </div>
    </div>
  )
}
