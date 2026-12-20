import { useEffect, useId, useRef, useState } from 'react'
import { isValidBoardCode, normalizeBoardCodeInput } from '../lib/boardCodes'

interface LoadBoardModalProps {
  open: boolean
  loading: boolean
  error: string | null
  onLoad: (code: string) => void
  onCancel: () => void
}

export function LoadBoardModal({ open, loading, error, onLoad, onCancel }: LoadBoardModalProps) {
  const titleId = useId()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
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
      setLocalError('Invalid board code.')
      return
    }
    setLocalError(null)
    onLoad(normalized)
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
          Load Board
        </h2>
        <label className="field board-code-field" htmlFor={inputId}>
          <span>Board Code</span>
          <input
            ref={inputRef}
            id={inputId}
            value={code}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={16}
            placeholder="Enter board code"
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
            {loading ? 'Loading board...' : 'Load Board'}
          </button>
        </div>
      </div>
    </div>
  )
}
