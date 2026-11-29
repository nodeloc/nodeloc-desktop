import { APP_PROTOCOL, SITE_ORIGIN } from '@shared/site'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useOpenLink } from '../lib/open-link'
import { desktopSiteTarget, paths } from '../lib/routes'

/**
 * Routes links handed over by the main process: `nodeloc://t/123/4` style
 * protocol launches and forum URLs from notification clicks.
 */
export function DeepLinkHandler(): null {
  const openLink = useOpenLink()
  const navigate = useNavigate()

  useEffect(() => window.nodeloc.events.onOpenSitePage(path => navigate(paths.sitePage(path))), [navigate])

  useEffect(() => {
    // React Router and rich-text controls handle their own clicks first. Catch plain anchors
    // before Electron resolves a relative href against the renderer's file or development URL.
    const onAnchor = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button > 1) return
      const anchor = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]')
      const href = anchor?.getAttribute('href')
      if (!href || href.startsWith('#') || anchor?.hasAttribute('download')) return
      const url = desktopSiteTarget(href, window.location.origin)
      if (!url) return
      event.preventDefault()
      openLink(url.href)
    }
    document.addEventListener('click', onAnchor)
    document.addEventListener('auxclick', onAnchor)
    return () => {
      document.removeEventListener('click', onAnchor)
      document.removeEventListener('auxclick', onAnchor)
    }
  }, [openLink])

  useEffect(
    () =>
      window.nodeloc.events.onDeepLink((url) => {
        const prefix = `${APP_PROTOCOL}://`
        const target = url.toLowerCase().startsWith(prefix) ? `${SITE_ORIGIN}/${url.slice(prefix.length).replace(/^\/+/, '')}` : url
        openLink(target)
      }),
    [openLink]
  )

  return null
}
