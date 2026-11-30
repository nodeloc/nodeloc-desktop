import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { Outlet, useLocation, type Location } from 'react-router'
import { PanelLeftOpen } from 'lucide-react'
import { IconButton } from '../components/Button'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { ToastHost } from '../components/ToastHost'
import { SignInDialog } from '../features/account/SignInDialog'
import { ChatUnreadSync } from '../features/chat/use-channels'
import { useAppearance } from '../styles/use-appearance'
import { useAuthSync } from '../features/account/use-session'
import { ComposerHost } from '../features/composer/ComposerHost'
import { Lightbox } from '../features/media/Lightbox'
import { ReferenceCards } from '../features/content/ReferenceCards'
import { UpdateNotifications } from '../features/settings/UpdateNotifications'
import { ShortcutsHost } from '../features/shortcuts/ShortcutsHost'
import { isPopoutWindow } from '../features/windows/window-mode'
import { cx } from '../lib/cx'
import styles from './AppShell.module.css'
import { DeepLinkHandler } from './DeepLinkHandler'
import { DetailPanel, useDetailKind } from './DetailPanel'
import { DetailDrawerButton, DetailDrawerContext } from './PanelControls'
import { DevHooks } from './DevHooks'
import { NodeRail } from './NodeRail'
import { Sidebar } from './Sidebar'
import { TitleBar } from './TitleBar'

const DEFAULT_SIDEBAR_WIDTH = 256
const MIN_SIDEBAR_WIDTH = 220
const MAX_SIDEBAR_WIDTH = 520
const TOPIC_LIST_WIDTH = 380
const MIN_TOPIC_WIDTH = 280
const SIDEBAR_STORAGE_KEY = 'layout.desktop.sidebarWidth'
const TOPIC_RATIO_STORAGE_KEY = 'layout.desktop.topicRatio'

function storedNumber(key: string, fallback: number): number {
  const stored = window.localStorage.getItem(key)
  if (stored === null) return fallback
  const value = Number(stored)
  return Number.isFinite(value) ? value : fallback
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function trackResize(event: ReactPointerEvent<HTMLDivElement>, onMove: (deltaX: number) => void): void {
  if (event.button !== 0) return
  event.preventDefault()
  const handle = event.currentTarget
  const startX = event.clientX
  handle.setPointerCapture(event.pointerId)

  const move = (moveEvent: PointerEvent): void => onMove(moveEvent.clientX - startX)
  const end = (): void => {
    handle.removeEventListener('pointermove', move)
    handle.removeEventListener('pointerup', end)
    handle.removeEventListener('pointercancel', end)
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', end)
  handle.addEventListener('pointercancel', end)
}

/**
 * Discord-style frame: node rail, context sidebar, main column and a detail
 * panel that folds away on narrower windows. Pop-out windows get the compact
 * frame: title bar and main column only.
 */
export function AppShell({ topicLocation }: { topicLocation?: Location }): React.JSX.Element {
  const { t } = useTranslation()
  const { pathname, key } = useLocation()
  const kind = useDetailKind()
  const [drawer, setDrawer] = useState<'channels' | 'detail' | null>(null)
  const drawerTrigger = useRef<HTMLElement | null>(null)
  function toggleDrawer(next: 'channels' | 'detail') {
    if (drawer !== next) drawerTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDrawer(drawer === next ? null : next)
  }
  useEffect(() => setDrawer(null), [key, topicLocation?.key])
  useEffect(() => {
    if (!drawer) return
    const surface = document.getElementById(drawer === 'channels' ? 'desktop-channels' : 'desktop-detail-panel')
    surface?.focus({ preventScroll: true })
    const media = window.matchMedia(drawer === 'channels' ? '(width < 1100px)' : '(width < 1280px)')
    const resize = () => { if (!media.matches) setDrawer(null) }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[aria-modal="true"], [role="menu"]')) {
        event.preventDefault()
        drawerTrigger.current?.focus({ preventScroll: true })
        setDrawer(null)
      }
    }
    media.addEventListener('change', resize)
    document.addEventListener('keydown', escape)
    return () => {
      media.removeEventListener('change', resize)
      document.removeEventListener('keydown', escape)
    }
  }, [drawer])
  const workspace = useRef<HTMLDivElement>(null)
  const [workspaceWidth, setWorkspaceWidth] = useState(0)
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const legacy = storedNumber('layout.sidebarWidth', 320)
    const initial = storedNumber(SIDEBAR_STORAGE_KEY, legacy === 320 ? DEFAULT_SIDEBAR_WIDTH : legacy)
    return clamp(initial, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH)
  })
  const [topicRatio, setTopicRatio] = useState<number | null>(() => {
    const legacy = storedNumber('layout.topicRatio', 0.5)
    const value = storedNumber(TOPIC_RATIO_STORAGE_KEY, legacy === 0.5 ? 0 : legacy)
    return value ? clamp(value, 0.2, 0.8) : null
  })
  useAuthSync()
  useAppearance()
  const compact = isPopoutWindow || pathname === '/settings'

  useEffect(() => window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarWidth)), [sidebarWidth])
  useEffect(() => window.localStorage.setItem(TOPIC_RATIO_STORAGE_KEY, String(topicRatio ?? 0)), [topicRatio])

  const split = Boolean(topicLocation) && !compact
  useLayoutEffect(() => {
    const element = workspace.current
    if (!split || !element) return
    const measure = (): void => setWorkspaceWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [split])

  const minColumn = Math.min(MIN_TOPIC_WIDTH, workspaceWidth * 0.45)
  const desired = topicRatio === null ? TOPIC_LIST_WIDTH : topicRatio * workspaceWidth
  const listWidth = workspaceWidth ? clamp(desired, minColumn, workspaceWidth - minColumn) : TOPIC_LIST_WIDTH
  const actualRatio = workspaceWidth ? listWidth / workspaceWidth : 0.5

  const resizeSidebar = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const startWidth = sidebarWidth
    trackResize(event, (delta) =>
      setSidebarWidth(clamp(Math.round(startWidth + delta), MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH))
    )
  }

  const setListWidth = (width: number): void => {
    if (workspaceWidth) setTopicRatio(clamp(width, minColumn, workspaceWidth - minColumn) / workspaceWidth)
  }

  const resizeTopic = (event: ReactPointerEvent<HTMLDivElement>): void => {
    trackResize(event, (delta) => setListWidth(listWidth + delta))
  }

  const shellStyle = {
    '--sidebar-width': `${sidebarWidth}px`,
    '--topic-list-width': `${listWidth}px`
  } as CSSProperties

  return (
    <DetailDrawerContext.Provider value={!compact && !topicLocation && kind ? {
      open: drawer === 'detail', toggle: () => toggleDrawer('detail'),
      members: kind.kind === 'node' || kind.kind === 'chat'
    } : null}>
    <div className={styles.shell} style={shellStyle} data-drawer={drawer ?? undefined}>
      <TitleBar navigationTools={!compact && <>
        <IconButton size="sm" className={styles.channelToggle} label={t('nav.channelPanel')}
          aria-expanded={drawer === 'channels'} aria-controls="desktop-channels"
          onClick={() => toggleDrawer('channels')}><PanelLeftOpen /></IconButton>
        <DetailDrawerButton fallback />
      </>} />
      <div className={styles.body}>
        {drawer && <button className={styles.drawerScrim} aria-label={t('common.close')} onClick={() => setDrawer(null)} />}
        {!compact && <NodeRail />}
        {!compact && (
          <ErrorBoundary resetKey={pathname} quiet>
            <Sidebar opened={drawer === 'channels'} />
          </ErrorBoundary>
        )}
        {!compact && (
          <div
            className={cx(styles.splitter, styles.sidebarSplitter)}
            role="separator"
            aria-orientation="vertical"
            aria-label={t('nav.resizeSidebar')}
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={MAX_SIDEBAR_WIDTH}
            aria-valuenow={sidebarWidth}
            tabIndex={0}
            onPointerDown={resizeSidebar}
            onDoubleClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              setSidebarWidth((value) =>
                clamp(value + (event.key === 'ArrowRight' ? 16 : -16), MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH)
              )
            }}
          />
        )}
        <div ref={workspace} className={styles.workspace}>
          <main className={cx(styles.main, compact && styles.compactMain, split && styles.splitMain)} data-topic-split={split || undefined}>
            <ErrorBoundary resetKey={pathname}>
              <Outlet />
            </ErrorBoundary>
            {!topicLocation && (
              <ErrorBoundary>
                <ComposerHost />
              </ErrorBoundary>
            )}
          </main>
          {topicLocation && !compact && (
            <div
              className={cx(styles.splitter, styles.topicSplitter)}
              role="separator"
              aria-orientation="vertical"
              aria-label={t('nav.resizeTopicColumns')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(actualRatio * 100)}
              tabIndex={0}
              onPointerDown={resizeTopic}
              onDoubleClick={() => setTopicRatio(null)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                event.preventDefault()
                setListWidth(listWidth + (event.key === 'ArrowRight' ? 1 : -1) * workspaceWidth * 0.03)
              }}
            />
          )}
          {!compact && (
            <ErrorBoundary resetKey={pathname} quiet>
              <DetailPanel topicLocation={topicLocation} kind={kind} open={drawer === 'detail'} />
            </ErrorBoundary>
          )}
        </div>
      </div>
      <Lightbox />
      <ReferenceCards />
      <SignInDialog />
        <DeepLinkHandler />
      {!isPopoutWindow && <ChatUnreadSync />}
      {!isPopoutWindow && <UpdateNotifications />}
      <ShortcutsHost />
      <ToastHost />
      {import.meta.env.DEV && <DevHooks />}
    </div>
    </DetailDrawerContext.Provider>
  )
}
