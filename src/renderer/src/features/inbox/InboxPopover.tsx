import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { create } from 'zustand'
import { useIsSignedIn } from '../account/use-session'
import { InboxPage, Notifications } from './InboxPage'
import styles from './InboxPage.module.css'

export const useInboxPopover = create<{ open: boolean; toggle: () => void; close: () => void }>((set) => ({
  open: false,
  toggle: () => set((state) => ({ open: !state.open })),
  close: () => set({ open: false })
}))

export function InboxPopover(): React.JSX.Element | null {
  const open = useInboxPopover((state) => state.open)
  return open ? <Popover /> : null
}

function Popover(): React.JSX.Element {
  const { t } = useTranslation()
  const signedIn = useIsSignedIn()
  const close = useInboxPopover((state) => state.close)
  const location = useLocation()
  const initial = useRef(location.key)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (location.key !== initial.current) close()
  }, [location.key, close])
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        close()
      }
      if (event.key === 'Tab') {
        const buttons = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]')
        if (!buttons?.length) return
        const first = buttons[0],
          last = buttons[buttons.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('keydown', keyboard)
      trigger?.focus()
    }
  }, [close])
  return createPortal(
    <div
      className={styles.overlay}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        ref={panel}
        className={styles.popover}
        role="dialog"
        aria-modal="true"
        aria-label={t('inbox.notifications')}
        tabIndex={-1}
      >
        {signedIn ? <Notifications preview close={close} /> : <InboxPage />}
      </div>
    </div>,
    document.body
  )
}
