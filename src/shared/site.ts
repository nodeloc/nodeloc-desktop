/** The forum every request goes to. */
export const SITE_ORIGIN = 'https://www.nodeloc.com'

/** Hosts whose links route inside the app instead of the system browser. */
export const SITE_HOSTS: readonly string[] = ['www.nodeloc.com', 'nodeloc.com']

/** Resolve a forum link with its canonical origin, including links copied from the desktop development renderer. */
export function canonicalSiteUrl(value: string | URL, rendererOrigin?: string): URL | null {
  try {
    const url = typeof value === 'string' ? new URL(value, SITE_ORIGIN) : value
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    const site = SITE_HOSTS.includes(url.hostname) && !url.port
    const renderer = url.origin === 'http://localhost:5173' || (rendererOrigin && url.origin === rendererOrigin)
    if (!site && !renderer) return null
    const canonical = new URL(SITE_ORIGIN)
    canonical.pathname = url.pathname
    canonical.search = url.search
    canonical.hash = url.hash
    return canonical
  } catch {
    return null
  }
}

/** Custom URL scheme; also carries the browser sign-in callback `nodeloc://auth?code=…`. */
export const APP_PROTOCOL = 'nodeloc'

/** Sign-in shortcuts in the desktop design, in display order. */
export const DESKTOP_SIGN_IN_PROVIDERS = ['github', 'google', 'telegram'] as const
export type DesktopSignInProvider = typeof DESKTOP_SIGN_IN_PROVIDERS[number]

/** Session partition shared by the in-app browser and app webviews. */
export const SESSION_PARTITION = 'persist:nodeloc'
