import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cx } from '../../lib/cx'
import { emojiUrl, useEmojiIndex } from '../content/use-emoji'
import styles from './EmojiPicker.module.css'

const COMMON_EMOJI = ['👍', '❤️', '😂', '😆', '😮', '😢', '👏', '🎉', '🔥', '👀', '🤔', '🙏', '💯', '🚀', '✅', '😍']

interface EmojiPickerProps {
  placement: 'top' | 'bottom'
  onSelect: (name: string) => void
  onClose: () => void
}

/**
 * A compact grid of common emoji, anchored to its parent element. Clicks
 * outside the parent (so its toggle button still toggles) and Esc close it.
 */
export function EmojiPicker({ placement, onSelect, onClose }: EmojiPickerProps): React.JSX.Element {
  const { t } = useTranslation()
  const emoji = useEmojiIndex()
  const root = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const anchor = root.current?.parentElement
      if (!anchor?.contains(event.target as Node)) close.current()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div ref={root} className={cx(styles.picker, styles[placement])} role="menu">
      <div className={styles.title}>{t('chat.message.commonEmoji')}</div>
      <div className={styles.grid}>
        {(emoji?.size ? [...emoji.keys()] : COMMON_EMOJI).map((name) => (
          <button key={name} type="button" role="menuitem" title={emoji?.size ? `:${name}:` : name} className={styles.emoji} onClick={() => onSelect(emoji?.size ? `:${name}:` : name)}>
            {emoji?.size ? <img src={emojiUrl(emoji, name)} alt={name} loading="lazy" draggable={false} /> : name}
          </button>
        ))}
      </div>
    </div>
  )
}
