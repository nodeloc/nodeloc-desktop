import { htmlToDOM, type Element, type DOMNode } from 'html-react-parser'
import { SITE_ORIGIN } from '@shared/site'
import type { ReferenceKind, SiteProfilePanels, SiteTagPanel, TagIndexRow, SitePostOrigin } from '@shared/site-views'
import type { AuthService } from './auth/auth-service'
import { nativeSiteFetch } from './api/native-fetch'

type View = 'tags' | 'tag' | 'profile' | 'postOrigin' | 'card'
const hasClass = (node: Element, cls: string) => (node.attribs.class || '').split(/\s+/).includes(cls)
function all(nodes: DOMNode[], check: (node: Element) => boolean): Element[] {
  const result: Element[] = []
  for (const node of nodes) {
    if (node.type !== 'tag' || node.name === 'svg') continue
    if (check(node)) result.push(node)
    result.push(...all(node.children as DOMNode[], check))
  }
  return result
}
function text(node?: DOMNode): string {
  if (!node) return ''
  if (node.type === 'text') return node.data
  return node.type === 'tag' && node.name !== 'svg' ? (node.children as DOMNode[]).map(text).join('').trim() : ''
}
function links(node?: Element) {
  return node ? all(node.children as DOMNode[], (e) => e.name === 'a') : []
}
function pathParts(node: Element) {
  try {
    const url = new URL(node.attribs.href, SITE_ORIGIN)
    if (url.origin !== SITE_ORIGIN) return []
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
    if (/^(?:en|zh-[A-Za-z]+|ja)$/.test(parts[0])) parts.shift()
    return parts
  } catch {
    return []
  }
}
export function parseSiteView(
  view: Exclude<View, 'card'>,
  name: string,
  html: string
): TagIndexRow[] | SiteTagPanel | SiteProfilePanels | SitePostOrigin | null {
  const nodes = htmlToDOM(html)
  const byClass = (cls: string) => all(nodes, (e) => hasClass(e, cls))[0]
  if (view === 'postOrigin') {
    const op = all(nodes, (el) => el.name === 'article' && el.attribs.id === 'post-1' && hasClass(el, 'op'))[0]
    if (!op) return null
    const body = all(op.children as DOMNode[], (el) => hasClass(el, 'op-body'))[0]
    if (!body || 'hidden' in body.attribs) return null
    // The template places the card directly after the author's prose. Ignore links inside user content.
    const parts = (body.children as DOMNode[]).filter((el): el is Element => el.type === 'tag')
    if (parts.some((el) => hasClass(el, 'rpt-gone'))) return { id: 0, state: 'unavailable' }
    const card = parts.find((el) => hasClass(el, 'rpt-origin'))
    if (!card) return null
    const elements = card.children as DOMNode[]
    const part = (cls: string) => all(elements, (el) => hasClass(el, cls))[0]
    const head = part('rpt-o-head')
    if (!head) return null
    const [prefix, id] = pathParts(head)
    if (prefix !== 't' || !/^[1-9]\d*$/.test(id)) return null
    const meta = part('rpt-o-meta')
    const node = meta && all(meta.children as DOMNode[], (el) => el.name === 'b')[0]
    const foot = part('rpt-o-foot')
    const footText = foot && all(foot.children as DOMNode[], (el) => el.name === 'span')[0]
    const gated = !!part('rpt-o-gate')
    return {
      id: Number(id),
      state: gated ? 'gated' : 'ok',
      title: text(part('rpt-o-title')),
      node_slug: text(node).replace(/^n\//, ''),
      author: text(part('rpt-o-who')).replace(/^u\//, ''),
      excerpt: gated ? undefined : text(part('rpt-o-text')),
      footer: text(footText)
    }
  }
  if (view === 'tags') {
    if (!byClass('tags-body')) throw Error('Tag list is unavailable')
    return all(nodes, (e) => hasClass(e, 'tag-card') && !!e.attribs['data-tag-name']).map(({ attribs: a }) => ({
      name: a['data-tag-name'],
      label: a['data-tag-label'],
      following: 'data-following' in a,
      today: Number(a['data-today']) || 0,
      topicCount: Number(a['data-count']) || 0
    }))
  }
  if (view === 'profile') {
    if (byClass('profile-side')?.attribs['data-profile']?.toLowerCase() !== name.toLowerCase())
      throw Error('Profile is unavailable')
    const folders = links(byClass('svp-prof-list')).flatMap((a) => {
      const [u, username, saved, id] = pathParts(a)
      return u === 'u' && username?.toLowerCase() === name.toLowerCase() && saved === 'saved' && /^\d+$/.test(id)
        ? [{ id: Number(id), name: text(a) }]
        : []
    })
    const joined = links(byClass('joined-nodes')).flatMap((a) => {
      const [n, slug] = pathParts(a)
      return n === 'n' && slug ? [{ slug, name: text(a) }] : []
    })
    return { folders, nodes: joined }
  }
  const head = byClass('tag-head')
  if (!head) throw Error('Tag is unavailable')
  const related = links(byClass('related-tags')).flatMap((a) => {
    const [prefix, tag] = pathParts(a)
    return prefix === 'tag' && tag ? [{ name: tag, label: text(a) || tag }] : []
  })
  const leaders = all(nodes, (e) => e.name === 'a' && hasClass(e, 'leader')).flatMap((a) => {
    const [prefix, username] = pathParts(a)
    return prefix === 'u' && username
      ? [{ username, detail: text(all(a.children as DOMNode[], (e) => e.name === 'small')[0]) }]
      : []
  })
  const filters = links(byClass('tag-filters')).flatMap((a) => {
    const [prefix, tag] = pathParts(a)
    if (prefix !== 'tag' || tag !== name) return []
    const link = new URL(a.attribs.href, SITE_ORIGIN)
    return [{ href: link.pathname + link.search, label: text(a) }]
  })
  const topics = all(nodes, (e) => hasClass(e, 'tag-row')).flatMap((row) => {
    const child = (cls: string) => all(row.children as DOMNode[], (e) => hasClass(e, cls))[0]
    const title = child('tag-row-title')
    if (!title) return []
    const [kind, id] = pathParts(title)
    if (kind !== 't' || !/^\d+$/.test(id)) return []
    const related = links(child('tag-row-meta')).map((a) => ({ path: pathParts(a), label: text(a) }))
    return [
      {
        id: Number(id),
        title: text(title),
        node: related.find((x) => x.path[0] === 'n')?.path[1] || '',
        author: related.find((x) => x.path[0] === 'u')?.path[1] || '',
        tags: related.filter((x) => x.path[0] === 'tag').map((x) => ({ name: x.path[1], label: x.label })),
        solved: child('solve-mark')?.attribs.title || '',
        time: text(
          all(row.children as DOMNode[], (e) => e.name === 'span' && !!e.attribs.title && !hasClass(e, 'solve-mark'))[0]
        ),
        replies: Number(text(child('tag-row-replies'))) || 0
      }
    ]
  })
  const paging = (rel: string) => {
    const link = all(
      nodes,
      (e) => e.name === 'a' && e.attribs.rel === rel && pathParts(e)[0] === 'tag' && pathParts(e)[1] === name
    )[0]
    if (!link) return undefined
    const url = new URL(link.attribs.href, SITE_ORIGIN)
    return url.pathname + url.search
  }
  const rules = byClass('rules')
  return {
    label: text(all(head.children as DOMNode[], (e) => e.name === 'h1')[0]).replace(/^#/, ''),
    description: text(byClass('tag-desc')),
    following: byClass('tag-follow-big')?.attribs['aria-pressed'] === 'true',
    followers: Number(text(all(nodes, (e) => 'data-tag-followers' in e.attribs)[0])) || 0,
    rules: rules ? all(rules.children as DOMNode[], (e) => e.name === 'li').map(text) : [],
    related,
    leaders,
    filters,
    topics,
    previous: paging('prev'),
    next: paging('next')
  }
}

/** These fields are only exposed by the site's server-rendered account and tag views. */
export async function readSiteView(
  auth: AuthService,
  view: View,
  name: unknown,
  expected: unknown,
  language: string,
  filter: unknown = '',
  page: unknown = 1,
  card?: { kind: ReferenceKind; node?: unknown }
) {
  if (
    typeof name !== 'string' ||
    name.length > 180 ||
    /[/\\\u0000-\u001f]/.test(name) ||
    name === '.' ||
    name === '..' ||
    (view !== 'tags' && !name)
  )
    throw Error('Invalid view')
  const user = () => {
    const s = auth.state()
    return s.status === 'signedIn' ? s.username : null
  }
  if (user() !== expected) throw Error('Account changed')
  const token = auth.getCredentials()?.token
  if (view === 'postOrigin' && !/^[1-9]\d*$/.test(name)) throw Error('Invalid topic')
  let path =
    view === 'tags'
      ? '/tags'
      : (view === 'tag' ? '/tag/' : view === 'postOrigin' ? '/t/' : '/u/') + encodeURIComponent(name)
  if (view === 'card') {
    if (!card) throw Error('Invalid card')
    const prefix = { user: 'u', node: 'n', tag: 'tag' }[card.kind]
    path = '/' + prefix + '/' + encodeURIComponent(name) + '/card'
  }
  const url = new URL(path, SITE_ORIGIN)
  if (card?.kind === 'user' && typeof card.node === 'string' && /^[\w-]{1,120}$/.test(card.node)) url.searchParams.set('node', card.node)
  if (view === 'tag') {
    if (typeof filter === 'string' && ['open', 'solved', 'replies', 'fresh'].includes(filter))
      url.searchParams.set('filter', filter)
    if (typeof page === 'number' && Number.isSafeInteger(page) && page > 1) url.searchParams.set('page', String(page))
  }
  const response = await nativeSiteFetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: 'text/html',
      'Accept-Language': language,
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    }
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    await response.body?.cancel()
    if (view === 'card' && response.status === 404) return null
    throw Error('Site view unavailable')
  }
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let html = '',
    size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 8 * 1024 * 1024) {
      await reader.cancel()
      throw Error('Site view too large')
    }
    html += decoder.decode(value, { stream: true })
  }
  if (user() !== expected || auth.getCredentials()?.token !== token) throw Error('Account changed')
  html += decoder.decode()
  return view === 'card' ? html : parseSiteView(view, name, html)
}
