import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { cx } from '../lib/cx'
import { IconButton } from './Button'
import styles from './Dialog.module.css'

interface DialogProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: number
  /** Allow Esc and backdrop clicks to close (default true). */
  dismissible?: boolean
  /** Render only the supplied card, without the standard panel chrome. */
  bare?: boolean
  /** Place the panel beside this element instead of centring it. */
  anchor?: HTMLElement | null
}

/** A modal panel over a dimmed backdrop. Focus moves inside on open and returns on close. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  width = 440,
  dismissible = true,
  bare = false,
  anchor
}: DialogProps): React.JSX.Element | null {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [anchorStyle, setAnchorStyle] = useState<CSSProperties>()

  const handlers = useRef({ dismissible, onClose })
  useLayoutEffect(() => { handlers.current = { dismissible, onClose } }, [dismissible, onClose])
  // Children with autoFocus run during commit, so remember the opener before rendering the portal.
  const opener = useRef<HTMLElement | null>(null)
  if (open && !panel.current && document.activeElement instanceof HTMLElement) opener.current = document.activeElement
  useLayoutEffect(() => {
    const dialog = panel.current
    if (!open || !dialog) return
    const previous = opener.current
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href],button,input,textarea,select,[tabindex],[contenteditable="true"]'
    )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[hidden],[inert]') &&
      el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
    if (!dialog.contains(document.activeElement)) {
      const first = controls().find(el => !el.hasAttribute('data-dialog-close'))
      ;(first ?? controls()[0] ?? dialog).focus()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      const modals = document.querySelectorAll('[aria-modal="true"]')
      if (event.defaultPrevented || modals[modals.length - 1] !== dialog) return
      if (event.key === 'Escape' && handlers.current.dismissible) {
        event.preventDefault()
        event.stopPropagation()
        handlers.current.onClose()
      } else if (event.key === 'Tab') {
        const elements = controls()
        const edge = event.shiftKey ? elements[0] : elements.at(-1)
        if (!elements.length || !dialog.contains(document.activeElement) || document.activeElement === dialog || document.activeElement === edge) {
          event.preventDefault()
          const target = event.shiftKey ? elements.at(-1) : elements[0]
          ;(target ?? dialog).focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open || !anchor) return

    const position = (): void => {
      const panelRect = panel.current?.getBoundingClientRect()
      if (!panelRect || !anchor.isConnected) return

      const anchorRect = anchor.getBoundingClientRect()
      const edge = 12
      const gap = 12
      const right = anchorRect.right + gap
      const left = right + panelRect.width <= window.innerWidth - edge
        ? right
        : anchorRect.left - panelRect.width - gap
      const top = anchorRect.top + anchorRect.height / 2 - panelRect.height / 2

      setAnchorStyle({
        left: Math.max(edge, Math.min(left, window.innerWidth - panelRect.width - edge)),
        top: Math.max(edge, Math.min(top, window.innerHeight - panelRect.height - edge))
      })
    }

    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [anchor, open])

  if (!open) return null

  return createPortal(
    <div
      className={cx(styles.backdrop, anchor && styles.anchoredBackdrop)}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        className={cx(styles.panel, bare && styles.barePanel, anchor && styles.anchoredPanel)}
        role="dialog"
        aria-modal="true"
        aria-label={bare && typeof title === 'string' ? title : undefined}
        aria-labelledby={!bare && title ? titleId : undefined}
        data-dialog-variant={bare ? 'bare' : 'default'}
        data-dialog-position={anchor ? 'anchored' : 'centered'}
        data-positioned={!anchor || anchorStyle ? '' : undefined}
        style={{ width, ...anchorStyle }}
        tabIndex={-1}
      >
        {!bare && (title || dismissible) && (
          <header className={styles.header}>
            <h2 className={styles.title} id={titleId}>{title}</h2>
            {dismissible && (
              <IconButton label={t('common.close')} size="sm" onClick={onClose} data-dialog-close>
                <X />
              </IconButton>
            )}
          </header>
        )}
        <div className={cx(styles.body, bare && styles.bareBody)}>{children}</div>
        {!bare && footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </div>,
    document.body
  )
}
