import { useState } from 'react'
import { cx } from '../lib/cx'
import { avatarUrl } from '../lib/discourse'
import styles from './Avatar.module.css'

interface AvatarProps {
  /** Discourse `avatar_template` with a `{size}` placeholder. */
  template?: string | null
  username: string
  size?: number
  className?: string
}

/** Round avatar with the same username-based fallback as the website. */
export function Avatar({ template, username, size = 32, className }: AvatarProps): React.JSX.Element {
  const [failed, setFailed] = useState<string>()
  const dimensions = { width: size, height: size }

  if (template && template !== failed) {
    return (
      <img
        className={cx(styles.avatar, className)}
        src={avatarUrl(template, size)}
        style={dimensions}
        alt=""
        loading="lazy"
        draggable={false}
        onError={() => setFailed(template)}
      />
    )
  }

  return (
    <span
      className={cx(styles.avatar, styles.fallback, className)}
      style={{ ...dimensions, backgroundColor: avatarTint(username), fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
    >
      {(Array.from(username)[0] ?? '?').toUpperCase()}
    </span>
  )
}

const tints = ['#007A52', '#0E7490', '#92400E', '#6D28D9', '#334155', '#B4380F',
  '#166534', '#9D174D', '#0F766E', '#A16207', '#3F6212', '#5B21B6']

function avatarTint(username: string): string {
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(username)) hash = Math.imul(hash ^ byte, 0x01000193)
  return tints[(hash >>> 0) % tints.length]
}
