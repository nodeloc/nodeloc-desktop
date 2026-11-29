import type { CSSProperties } from 'react'
import { SITE_HOSTS, SITE_ORIGIN } from '@shared/site'
import type { ReferenceKind } from '@shared/site-views'
import { absoluteUrl } from '../../lib/discourse'
import { useAuthState } from '../account/use-session'

export interface PostReferenceTarget { kind: ReferenceKind; name: string; href: string }

/** The server already resolves mentions against visible entities and leaves unknown names and code alone. */
export function postReference(anchor: Element): PostReferenceTarget | undefined {
  const href = anchor.getAttribute('href')
  if (!href || !anchor.classList.contains('mention') || anchor.closest('pre, code')) return
  try {
    const url = new URL(href, SITE_ORIGIN)
    if (!SITE_HOSTS.includes(url.hostname) || !['http:', 'https:'].includes(url.protocol) ||
        url.port || url.username || url.password || url.hash || url.search) return
    const match = /^\/(u|n|tag)\/([^/]+)\/?$/.exec(url.pathname)
    if (!match) return
    const name = decodeURIComponent(match[2])
    if (!name || name.length > 180 || /[/\\\x00-\x1f]/.test(name)) return
    const kind = ({ u: 'user', n: 'node', tag: 'tag' } as const)[match[1] as 'u' | 'n' | 'tag']
    const declared = anchor.getAttribute('data-hc')
    if (declared && declared !== kind + ':' + name) return
    return { kind, name, href: url.href }
  } catch { return }
}

export function PostReference({ target, source }: { target: PostReferenceTarget; source: Element }) {
  const auth = useAuthState()
  const { kind, name, href } = target
  const me = kind === 'user' && auth.status === 'signedIn' && auth.username?.toLowerCase() === name.toLowerCase()
  const badge = source.querySelector('span.mn-av')
  const color = badge?.getAttribute('data-letter-color') ?? ''
  const style: CSSProperties | undefined = /^#[a-f\d]{6}$/i.test(color) ? { backgroundColor: color } : undefined
  const photos = kind === 'node' ? Array.from(source.querySelectorAll('img.mn-av[src]')) : []
  return <a className={'mention mn-' + kind + (me ? ' mn-me' : '')} href={href} data-post-reference={kind}
    data-reference-name={name} aria-haspopup="dialog" title={source.getAttribute('title') || undefined}>
    {kind === 'node' && (photos.length ? photos.map((img, i) =>
      <img key={i} className={img.className} alt="" src={absoluteUrl(img.getAttribute('src')!)} />) :
      <span aria-hidden="true" className={'mn-av' + (badge?.classList.contains('mn-av-dk') ? ' mn-av-dk' : '')}
        data-letter={badge?.getAttribute('data-letter') || Array.from(source.getAttribute('title') || name)[0]} style={style} />)}
    {kind === 'node' ? 'n/' + name : source.textContent || (kind === 'tag' ? '#' : '@') + name}
  </a>
}
