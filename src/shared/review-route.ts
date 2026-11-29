import { SITE_HOSTS, SITE_ORIGIN } from './site'

function forumUrl(input: string | URL): URL | null {
  try {
    const url = typeof input === 'string' ? new URL(input, input.startsWith('/') ? SITE_ORIGIN : undefined) : input
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      SITE_HOSTS.includes(url.hostname) && !url.port && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

/** The website uses two addresses for the staff queue and a separate queue for each node. */
export function nativeReviewRoute(input: string | URL): string | null {
  const url = forumUrl(input)
  if (!url) return null
  if (/^\/(?:admin\/)?review\/?$/.test(url.pathname)) {
    const query = new URLSearchParams()
    for (const key of ['status', 'kind', 'item']) {
      const value = url.searchParams.get(key)
      if (value) query.set(key, value)
    }
    return '/review' + (query.size ? '?' + query : '')
  }
  const node = /^\/n\/([^/]+)\/(manage|mod\/review)\/?$/.exec(url.pathname)
  if (!node || (node[2] === 'manage' && url.hash !== '#review')) return null
  const item = url.searchParams.get('item')
  return '/n/' + node[1] + '/mod/review' + (item === null ? '' : '?' + new URLSearchParams({ item }))
}

/** The remaining staff pages keep their original address in the desktop shell. */
export function siteAdminRoute(input: string | URL): string | null {
  const url = forumUrl(input)
  return url && /^\/admin(?:\/|$)/.test(url.pathname) ? url.pathname + url.search + url.hash : null
}
