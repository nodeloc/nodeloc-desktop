import { useCallback, useEffect, type RefObject } from 'react'
import { useNavigate } from 'react-router'
import { useLightbox } from '../features/media/lightbox-store'
import { siteAttachmentKind } from '@shared/site-attachment'
import { isSiteUrl, parseSiteHref, paths, siteUrlToRoute } from './routes'

/**
 * The single place a link decides where it goes:
 * forum pages with a native screen → in-app route; other forum pages →
 * embedded site page; images and files → preview or download.
 */
export function useOpenLink(): (href: string) => void {
  const navigate = useNavigate()

  return useCallback(
    (href: string) => {
      const url = parseSiteHref(href, window.location.origin)
      if (!url) return

      if (url.protocol === 'mailto:') {
        void window.nodeloc.shell.openExternal(url.href)
        return
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return

      const attachment = siteAttachmentKind(url)
      if (attachment === 'image') {
        useLightbox.getState().open([{ src: url.href }], 0)
        return
      }
      if (attachment === 'file') {
        void window.nodeloc.shell.saveFile(url.href)
        return
      }
      if (isSiteUrl(url)) {
        navigate(siteUrlToRoute(url) ?? paths.sitePage(url.pathname + url.search + url.hash))
        return
      }

      void window.nodeloc.shell.openExternal(url.href)
    },
    [navigate]
  )
}

/**
 * Routes clicks on any `<a href>` inside the container through
 * `useOpenLink`, so rendered post HTML never navigates the app window.
 */
export function useLinkInterception(container: RefObject<HTMLElement | null>): void {
  const openLink = useOpenLink()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const onClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || event.button !== 0) return
      const anchor = (event.target as Element | null)?.closest?.('a[href]')
      if (!anchor || !element.contains(anchor)) return
      const href = anchor.getAttribute('href')
      if (!href || href.startsWith('#')) return
      event.preventDefault()
      openLink(href)
    }
    element.addEventListener('click', onClick)
    return () => element.removeEventListener('click', onClick)
  }, [container, openLink])
}
