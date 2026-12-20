function contentBox(box: HTMLElement): { width: number; height: number } {
  const style = getComputedStyle(box)
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
  return {
    width: Math.max(0, box.clientWidth - padX),
    height: Math.max(0, box.clientHeight - padY),
  }
}

function longestWordWidth(text: string, font: string): number {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return 0
  ctx.font = font
  return text
    .split(/\s+/)
    .filter(Boolean)
    .reduce((max, word) => Math.max(max, ctx.measureText(word).width), 0)
}

export function fitNode(
  node: HTMLElement,
  box: HTMLElement,
  text: string,
  maxPx: number,
  minPx: number,
): void {
  const { width, height } = contentBox(box)
  const slot = box.querySelector('.stamp-slot')
  const slotHeight = slot instanceof HTMLElement ? slot.offsetHeight : 0
  const availableHeight = Math.max(0, height - slotHeight)
  let size = maxPx
  node.style.fontSize = `${size}px`

  const fits = () => {
    const font = getComputedStyle(node).font
    const wordFits = longestWordWidth(text, font) <= width + 0.5
    return wordFits && node.scrollHeight <= availableHeight && node.scrollWidth <= width + 0.5
  }

  while (size > minPx && !fits()) {
    size -= 0.5
    node.style.fontSize = `${size}px`
  }
}
