import { useLayoutEffect, useRef } from 'react'
import { fitNode } from '../lib/fitText'

interface FittedTextProps {
  text: string
  className?: string
  maxPx: number
  minPx?: number
  fitKey?: string
}

export function FittedText({ text, className, maxPx, minPx = 8, fitKey = '' }: FittedTextProps) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const node = ref.current
    const box = node?.closest('.bingo-cell')
    if (!node || !(box instanceof HTMLElement)) return

    const fit = () => fitNode(node, box, text, maxPx, minPx)
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    return () => observer.disconnect()
  }, [text, maxPx, minPx, fitKey])

  return (
    <span ref={ref} className={className}>
      {text}
    </span>
  )
}
