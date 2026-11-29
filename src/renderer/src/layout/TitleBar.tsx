import { ChevronLeft, ChevronRight, Bell, CircleHelp, Search } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import wordmark from '../../../../invox/branding/nodeloc-wordmark-duotone.svg'
import { IconButton } from '../components/Button'
import { useRequireSignIn } from '../features/account/use-session'
import { InboxPopover, useInboxPopover } from '../features/inbox/InboxPopover'
import { useNotificationCounts } from '../features/inbox/use-notifications'
import { useShortcutsUi } from '../features/shortcuts/shortcuts-store'
import { useThemeSource } from './ThemeSwitcher'
import styles from './TitleBar.module.css'
import { OnboardingEntry } from './OnboardingEntry'

export function TitleBar({ navigationTools }: { navigationTools?: ReactNode }): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const requireSignIn = useRequireSignIn()
  const counts = useNotificationCounts()
  const priority = counts?.unreadHighPriority ?? 0
  const inboxOpen = useInboxPopover((state) => state.open)
  const toggleInbox = useInboxPopover((state) => state.toggle)
  const switcher = useShortcutsUi((state) => state.setSwitcherOpen)
  const { setSource } = useThemeSource()
  const help = useShortcutsUi((state) => state.setHelpOpen)

  useEffect(() => {
    const searchShortcut = (event: KeyboardEvent): void => {
      if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey || event.defaultPrevented) return
      if (event.key.toLowerCase() === 'l') {
        event.preventDefault()
        setSource(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'light' : 'dark')
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        navigate('/search')
      }
    }
    window.addEventListener('keydown', searchShortcut)
    return () => window.removeEventListener('keydown', searchShortcut)
  }, [navigate, setSource])

  return (
    <header className={styles.titleBar}>
      <div className={styles.brand}>
        <img src={wordmark} alt="nodeloc" width={84} height={25} draggable={false} />
      </div>
      <div className={styles.navigation}>
        {navigationTools}
        <IconButton label={t('nav.back')} size="sm" onClick={() => navigate(-1)}>
          <ChevronLeft />
        </IconButton>
        <IconButton label={t('nav.forward')} size="sm" onClick={() => navigate(1)}>
          <ChevronRight />
        </IconButton>
      </div>
      <button
        type="button"
        className={styles.search}
        aria-label={t('nav.search')}
        aria-haspopup="dialog"
        onClick={() => switcher(true)}
      >
        <Search size={15} />
        <span>{t('nav.searchPlaceholder')}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className={styles.tools}>
        <OnboardingEntry />
        <IconButton
          label={t('nav.inbox')}
          size="sm"
          className={styles.inbox}
          aria-haspopup="dialog"
          aria-expanded={inboxOpen}
          onClick={() => {
            if (requireSignIn()) toggleInbox()
          }}
        >
          <Bell />
          {priority > 0 ? <span className={styles.badge}>{priority > 99 ? '99+' : priority}</span>
            : !!counts?.allUnread && <span className={styles.unreadDot} aria-label={t('chat.unread', { count: counts.allUnread })} />}
        </IconButton>
        <IconButton label={t('shortcuts.help.title')} size="sm" onClick={() => help(true)}>
          <CircleHelp />
        </IconButton>
      </div>
      <InboxPopover />
    </header>
  )
}
