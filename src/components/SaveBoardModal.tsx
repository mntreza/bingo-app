import { useEffect, useId, useRef, useState } from 'react'
import { copyText } from '../lib/clipboard'
import { boardShareUrl } from '../lib/boardCodes'
import { CheckCircleIcon } from './Icons'

interface SaveBoardModalProps {
  open: boolean
  code: string
  onClose: () => void
}

export function SaveBoardModal({ open, code, onClose }: SaveBoardModalProps) {
  const titleId = useId()
  const doneRef = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => doneRef.current?.focus(), 0)

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(null), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  if (!open) return null

  async function handleCopy(kind: 'code' | 'link') {
    const value = kind === 'code' ? code : boardShareUrl(code)
    const ok = await copyText(value)
    if (ok) setCopied(kind)
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog board-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="save-success-icon" aria-hidden="true">
          <CheckCircleIcon />
        </div>
        <h2 id={titleId} className="dialog-title">
          Bingo Board Saved!
        </h2>
        <p className="board-code" aria-live="polite">
          {code}
        </p>
        <p className="dialog-copy">Share this code with your friends so they can load your Bingo Board.</p>
        <div className="dialog-stack">
          <button type="button" className="btn secondary" onClick={() => void handleCopy('code')}>
            {copied === 'code' ? 'Copied!' : 'Copy Code'}
          </button>
          <button type="button" className="btn secondary" onClick={() => void handleCopy('link')}>
            {copied === 'link' ? 'Copied!' : 'Share Link'}
          </button>
          <button ref={doneRef} type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
