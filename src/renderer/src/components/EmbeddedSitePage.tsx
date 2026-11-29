import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import type { EmbeddedAppBounds } from '@shared/bridge'
import { SITE_ORIGIN } from '@shared/site'
import { paths } from '../lib/routes'
import { Button } from './Button'
import { EmptyState } from './EmptyState'
import { Spinner } from './Spinner'
import styles from './EmbeddedSitePage.module.css'

function surfaceBounds(element: HTMLElement): EmbeddedAppBounds {
  const rect = element.getBoundingClientRect()
  const overlay = document.querySelector('[aria-modal="true"], [role="dialog"], [role="menu"], [data-drawer]')
  return {
    x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height),
    visible: !overlay && document.visibilityState === 'visible' && rect.width > 1 && rect.height > 1
  }
}

type EmbeddedPageProps = {
  path: string
  className?: string
} & ({ kind: 'admin'; username: string } | { kind: 'site'; username?: string })

/** Reflect navigation inside the native web surface in the desktop back stack. */
export function EmbeddedSitePage({ kind, path: route, username, className }: EmbeddedPageProps) {
  const { t } = useTranslation()
  const element = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const [source, setSource] = useState(route)
  const [attempt, retry] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const displayed = useRef(route)
  const currentView = useRef('')
  const navigateRef = useRef(navigate)
  useLayoutEffect(() => { navigateRef.current = navigate }, [navigate])
  useLayoutEffect(() => {
    if (displayed.current !== route) {
      displayed.current = route
      setSource(route)
      // Back can target the initial URL of an already-mounted view.
      retry(n => n + 1)
    }
  }, [route])
  useEffect(() => {
    const subscribe = kind === 'admin' ? window.nodeloc.events.onAdminLocation : window.nodeloc.events.onSiteLocation
    return subscribe((viewId, next) => {
      if (currentView.current !== viewId || displayed.current === next) return
      displayed.current = next
      navigateRef.current(kind === 'admin' ? next : paths.sitePage(next))
    })
  }, [kind])

  useLayoutEffect(() => {
    const host = element.current
    if (!host) return
    const viewId = kind + '-' + crypto.randomUUID()
    currentView.current = viewId
    let alive = true
    let frame = 0
    let previous = ''
    setState('loading')
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const bounds = surfaceBounds(host)
        const key = JSON.stringify(bounds)
        if (previous !== key) {
          previous = key
          void window.nodeloc.apps.update(viewId, bounds)
        }
      })
    }
    const request = { viewId, url: SITE_ORIGIN + source, ...surfaceBounds(host) }
    const mounted = kind === 'admin'
      ? window.nodeloc.browser.mountAdmin({ ...request, expectedUsername: username })
      : window.nodeloc.browser.mountSiteView({ ...request, expectedUsername: username })
    void mounted.then(ok => { if (alive) setState(ok ? 'ready' : 'error') }, () => { if (alive) setState('error') })
    const size = new ResizeObserver(update)
    size.observe(host)
    const overlays = new MutationObserver(update)
    overlays.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'role', 'data-drawer'] })
    document.addEventListener('visibilitychange', update)
    window.addEventListener('resize', update)
    document.addEventListener('scroll', update, true)
    return () => {
      alive = false
      currentView.current = ''
      size.disconnect()
      overlays.disconnect()
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('scroll', update, true)
      cancelAnimationFrame(frame)
      void window.nodeloc.apps.unmount(viewId)
    }
  }, [source, attempt, username, kind])
  return <div ref={element} className={className ?? styles.surface}>
    {state === 'loading' && <Spinner />}
    {state === 'error' && <EmptyState title={t(kind === 'admin' ? 'siteReview.loadFailed' : 'errors.sitePageLoad')}
      action={<Button onClick={() => retry(n => n + 1)}>{t('common.retry')}</Button>} />}
  </div>
}
