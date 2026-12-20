import goldenTrophyUrl from '../assets/golden-trophy.png'

interface GoldenTrophyProps {
  className?: string
  title?: string
}

export function GoldenTrophy({ className, title }: GoldenTrophyProps) {
  const decorative = !title

  return (
    <img
      className={className ? `${className} object-contain` : 'object-contain'}
      src={goldenTrophyUrl}
      alt={title ?? ''}
      title={title}
      width={512}
      height={512}
      draggable={false}
      decoding="async"
      role={decorative ? 'presentation' : undefined}
      aria-hidden={decorative ? true : undefined}
    />
  )
}
