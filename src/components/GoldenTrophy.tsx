import { useId } from 'react'

interface GoldenTrophyProps {
  className?: string
  title?: string
}

export function GoldenTrophy({ className, title }: GoldenTrophyProps) {
  const uid = useId().replace(/:/g, '')
  const fillId = `trophy-fill-${uid}`
  const shineId = `trophy-shine-${uid}`
  const shadowId = `trophy-shadow-${uid}`

  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      role={title ? 'img' : 'presentation'}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={fillId} x1="18" y1="8" x2="46" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFF4D6" />
          <stop offset="0.42" stopColor="#F5E2AE" />
          <stop offset="1" stopColor="#E8D19A" />
        </linearGradient>
        <linearGradient id={shineId} x1="22" y1="10" x2="40" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFFDF8" stopOpacity="0.95" />
          <stop offset="1" stopColor="#F5E2AE" stopOpacity="0" />
        </linearGradient>
        <filter id={shadowId} x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="#896626" floodOpacity="0.35" />
        </filter>
      </defs>
      <g filter={`url(#${shadowId})`}>
        <path
          d="M20.5 12.5h23c.4 0 .8.4.8.9v3.2c0 8.7-4.3 15.2-10.4 17.3v4.4h4.6c.7 0 1.2.5 1.2 1.2v1.7H24.3v-1.7c0-.7.5-1.2 1.2-1.2h4.6v-4.4C24 31.8 19.7 25.3 19.7 16.6v-3.2c0-.5.4-.9.8-.9Z"
          fill={`url(#${fillId})`}
          stroke="#B38B3D"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M19.8 16.2c-4.6.4-7.4 3.2-7.4 7.1 0 4.2 3.4 7.2 8.2 7.5"
          fill="none"
          stroke="#B38B3D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M44.2 16.2c4.6.4 7.4 3.2 7.4 7.1 0 4.2-3.4 7.2-8.2 7.5"
          fill="none"
          stroke="#B38B3D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M22.8 43.8h18.4c.8 0 1.4.6 1.4 1.4v2.1c0 .8-.6 1.4-1.4 1.4H22.8c-.8 0-1.4-.6-1.4-1.4v-2.1c0-.8.6-1.4 1.4-1.4Z"
          fill="#C5A15B"
          stroke="#896626"
          strokeWidth="1.1"
        />
        <path
          d="M18.6 50.2h26.8c1 0 1.8.8 1.8 1.8v1.6c0 1-.8 1.8-1.8 1.8H18.6c-1 0-1.8-.8-1.8-1.8V52c0-1 .8-1.8 1.8-1.8Z"
          fill="#B38B3D"
          stroke="#896626"
          strokeWidth="1.1"
        />
        <path d="M24.2 15.4c1.8 6.8 4.8 10.8 7.8 12.2" fill="none" stroke={`url(#${shineId})`} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="32" cy="22.5" r="3.1" fill="#F5E2AE" stroke="#B38B3D" strokeWidth="0.8" />
      </g>
    </svg>
  )
}
