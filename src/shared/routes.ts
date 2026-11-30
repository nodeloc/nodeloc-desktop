import { canonicalSiteUrl, SITE_ORIGIN } from './site'
import { siteAttachmentKind } from './site-attachment'
import { nativeReviewRoute, siteAdminRoute } from './review-route'

/** Views supported by the home topic feed. */
export const FEED_FILTERS = ['latest', 'joined', 'hot', 'new', 'unanswered', 'rising', 'featured', 'unread', 'bookmarks'] as const
export type FeedFilter = (typeof FEED_FILTERS)[number]

/** Views inside a node (category list filters). */
export const NODE_VIEWS = ['latest', 'new', 'hot', 'featured', 'rising', 'unanswered'] as const
export type NodeView = (typeof NODE_VIEWS)[number]

export const SEARCH_SCOPES = ['topics', 'posts', 'nodes', 'users', 'tags', 'all', 'apps'] as const
export type SearchScope = (typeof SEARCH_SCOPES)[number]

export const PROFILE_TABS = ['topics', 'replies', 'bookmarks', 'badges', 'nodes', 'activity', 'likes', 'points'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

/** In-app route builders. Keep every route string here so links never drift. */
export const paths = {
  home: (): string => '/',
  sitePage: (path: string): string => '/site?' + new URLSearchParams({ path }),
  feed: (filter: FeedFilter): string => `/feed/${filter}`,
  nodes: (): string => '/nodes',
  nodeGroup: (parentId: number): string => `/nodes/${parentId}`,
  node: (slug: string, view?: NodeView): string =>
    view && view !== 'latest' ? `/n/${encodeURIComponent(slug)}/${view}` : `/n/${encodeURIComponent(slug)}`,
  nodeTag: (slug: string, tag: string, view?: NodeView): string => {
    const route = `/n/${encodeURIComponent(slug)}/tag/${encodeURIComponent(tag)}`
    return view && view !== 'latest' ? route + '/' + view : route
  },
  /** A node's mod tools; `overview` (or no section) is the tools' front page. */
  nodeMod: (slug: string, section?: string): string =>
    section && section !== 'overview'
      ? `/n/${encodeURIComponent(slug)}/mod/${encodeURIComponent(section)}`
      : `/n/${encodeURIComponent(slug)}/mod`,
  category: (id: number): string => `/c/${id}`,
  topic: (topicId: number, postNumber?: number): string =>
    postNumber && postNumber > 1 ? `/t/${topicId}/${postNumber}` : `/t/${topicId}`,
  user: (username: string, tab?: ProfileTab): string =>
    tab && tab !== 'topics' ? `/u/${encodeURIComponent(username)}/${tab}` : `/u/${encodeURIComponent(username)}`,
  tag: (slug: string): string => `/tag/${encodeURIComponent(slug)}`,
  customFeed: (_username: string, id: string): string => `/feeds/${encodeURIComponent(id)}`,
  search: (query?: string, scope?: SearchScope): string => {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (scope && scope !== 'all') params.set('scope', scope)
    const qs = params.toString()
    return qs ? `/search?${qs}` : '/search'
  },
  inbox: (): string => '/inbox',
  messages: (group?: string): string => (group ? `/inbox/messages/group/${encodeURIComponent(group)}` : '/inbox/messages'),
  chat: (channelId?: number, messageId?: number): string =>
    channelId === undefined ? '/chat' : messageId ? `/chat/${channelId}/${messageId}` : `/chat/${channelId}`,
  apps: (): string => '/apps',
  app: (slug: string): string => `/apps/${encodeURIComponent(slug)}`,
  settings: (): string => '/settings',
  admin: (): string => '/admin',
  adminUser: (id: number): string => '/admin/users/' + id,
  review: (): string => '/review',
  gallery: (): string => '/gallery'
}

export function isSiteUrl(url: URL): boolean {
  return canonicalSiteUrl(url) !== null
}

/** Includes signed attachments hosted by the site's CDN. Their source URL must remain intact. */
export function desktopSiteTarget(value: string | URL, rendererOrigin?: string): URL | null {
  try {
    if (typeof value === 'string' && !value.trim()) return null
    const url = typeof value === 'string' ? new URL(value, SITE_ORIGIN) : value
    return siteAttachmentKind(url) ? url : canonicalSiteUrl(url, rendererOrigin)
  } catch {
    return null
  }
}

/** Parses an href that may be relative to the forum. */
export function parseSiteHref(href: string, rendererOrigin?: string): URL | null {
  try {
    if (!href.trim()) return null
    const url = new URL(href, SITE_ORIGIN)
    return desktopSiteTarget(url, rendererOrigin) ?? url
  } catch {
    return null
  }
}

const FEED_PATHS: Record<string, FeedFilter> = {
  latest: 'latest',
  joined: 'joined',
  hot: 'hot',
  new: 'new',
  top: 'rising',
  rising: 'rising',
  fresh: 'new',
  featured: 'featured',
  unread: 'unread',
  bookmarks: 'bookmarks'
}

/** discourse-apps paths under /apps that aren't app slugs (see the plugin's routes.rb). */
const WEB_ONLY_APP_PATHS = new Set(['installs', 'directory', 'nodes', 'cli', 'authoring', 'admin'])

const decode = (segment: string): string => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

const toInt = (value: string | undefined): number | undefined => {
  if (!value || !/^\d+$/.test(value)) return undefined
  return Number(value)
}

/**
 * Maps a forum URL to an in-app route, or null when the app has no native
 * screen for it (those open in the in-app browser).
 */
export function siteUrlToRoute(input: URL): string | null {
  const url = canonicalSiteUrl(input)
  if (!url) return null
  const staffRoute = nativeReviewRoute(url) ?? siteAdminRoute(url)
  if (staffRoute) return staffRoute
  const segments = url.pathname.replace(/\.json$/, '').split('/').filter(Boolean)
  const [head, a, b, c] = segments

  if (segments.length === 0) return paths.home()
  if (head === 'nodes') {
    if (segments.length === 1) return paths.nodes()
    const group = toInt(a)
    return group && segments.length === 2 ? paths.nodeGroup(group) : null
  }
  if (head === 'feed' && segments.length === 2 && (a === 'recommended' || FEED_FILTERS.includes(a as FeedFilter))) {
    return '/feed/' + a + url.search
  }
  if (head === 'energy' && segments.length === 1) return '/energy'
  if (head === 'following' && a === 'people' && segments.length === 2) return '/following/people'
  if (head === 'inbox') {
    if (segments.length === 1) return paths.inbox() + url.search
    if (a === 'messages' && segments.length === 2) return paths.messages()
    if (a === 'messages' && b === 'group' && c && segments.length === 4) return paths.messages(decode(c))
    return null
  }
  if (head === 'my' && a === 'nodes' && segments.length === 2) {
    const search = new URLSearchParams()
    for (const key of ['tab','sort','q']) {
      const value = url.searchParams.get(key)
      if (value) search.set(key,value)
    }
    return '/my/nodes' + (search.size ? '?' + search.toString() : '')
  }
  if (head === 'settings' && segments.length === 1) {
    // Groups and staff/security handoffs are rendered by the website.
    if (url.search || url.hash.includes(':~:')) return null
    const tabs: Record<string,string> = { account:'account',profile:'profile',privacy:'privacy',prefs:'feed',notify:'notifications',status:'status' }
    const hash = url.hash.slice(1)
    if (!hash) return '/settings?tab=account'
    return Object.prototype.hasOwnProperty.call(tabs,hash) ? '/settings?tab=' + tabs[hash] : null
  }
  if (segments.length === 1 && (head === 'saved' || head === 'bookmarks')) {
    const folder = url.searchParams.get('folder')
    return paths.feed('bookmarks') + (folder && /^(?:\d+|unfiled)$/.test(folder) ? '?folder=' + folder : '')
  }
  if (segments.length === 1 && head === 'for-you') return '/feed/recommended'
  if (segments.length === 1 && head === 'points') return '/energy'
  if (segments.length === 1 && head === 'achievements' && url.hash === '#rules') return '/achievements#rules'
  if (segments.length === 1 && head === 'trades') {
    const order = toInt(url.searchParams.get('order') ?? undefined)
    return order ? '/trades?order=' + order : '/trades'
  }
  if (segments.length === 1 && ['achievements', 'invites', 'games', 'tags', 'rank', 'drafts', 'history', 'following'].includes(head)) return '/' + head

  if (segments.length === 1 && Object.hasOwn(FEED_PATHS, head)) return paths.feed(FEED_PATHS[head])

  switch (head) {
    case 't': {
      // /t/{id} · /t/{id}/{post} · /t/{slug}/{id} · /t/{slug}/{id}/{post}
      const id = toInt(a)
      if (id !== undefined && b === undefined) return paths.topic(id, toInt(url.searchParams.get('post') ?? /^#post-(\d+)$/.exec(url.hash)?.[1]))
      if (id !== undefined && toInt(b) !== undefined && c === undefined) {
        // Ambiguous: numeric slug. Discourse slugs are never purely numeric, so /t/{id}/{post}.
        return paths.topic(id, toInt(b))
      }
      const topicId = toInt(b)
      if (topicId !== undefined && (segments.length === 3 || (segments.length === 4 && toInt(c) !== undefined))) {
        return paths.topic(topicId, toInt(c))
      }
      return null
    }
    case 'n': {
      // /n/{slug} is a node page; /n/{slug}/{topicId}[/{post}] is a nested topic.
      if (!a) return null
      // /n/{slug}/mod[/{section}] is the node's mod tools.
      if (segments.length === 3 && (b === 'rules' || b === 'events')) return paths.node(decode(a)) + '/' + b
      if (b === 'mod' && segments.length <= 4) return paths.nodeMod(decode(a), c ? decode(c) : undefined)
      if (b === 'tag' && c && (segments.length === 4 || (segments.length === 5 && NODE_VIEWS.includes(segments[4] as NodeView)))) {
        return paths.nodeTag(decode(a), decode(c), segments[4] as NodeView | undefined)
      }
      if (b === 'manage') {
        const sections: Record<string, string> = {
          overview: 'overview', settings: 'overview', requests: 'members', members: 'members', rules: 'rules',
          review: 'review', log: 'log', access: 'access'
        }
        const section = url.hash.slice(1)
        if (url.search || c || (section && !Object.hasOwn(sections, section))) return null
        return paths.nodeMod(decode(a), sections[section])
      }
      const topicId = toInt(b)
      if (topicId !== undefined && (segments.length === 3 || (segments.length === 4 && toInt(c) !== undefined))) {
        return paths.topic(topicId, toInt(c))
      }
      if (segments.length === 2 || (segments.length === 3 && NODE_VIEWS.includes(b as NodeView))) return paths.node(decode(a), b as NodeView | undefined)
      return null
    }
    case 'c': {
      // /c/{parent}/{child}/{id}[/l/{filter}] — the id is the last numeric segment.
      const listIndex = segments.indexOf('l')
      const path = listIndex === -1 ? segments.slice(1) : segments.slice(1, listIndex)
      const id = toInt(path[path.length - 1])
      return id !== undefined ? paths.category(id) : null
    }
    case 'u': {
      if (!a) return null
      if (b === 'messages' || b === 'preferences' || b === 'notifications') return null
      if (segments.length > 3 || (b && !PROFILE_TABS.includes(b as ProfileTab))) return null
      return paths.user(decode(a), b as ProfileTab | undefined)
    }
    case 'tag':
    case 'tags': {
      if (head === 'tags' && a !== 'c' && segments.length === 1) return null
      if (!a || segments.length !== 2) return null
      const params = new URLSearchParams()
      const filter = url.searchParams.get('filter')
      const page = url.searchParams.get('page')
      if (filter && ['fresh','replies','open','solved'].includes(filter)) params.set('filter',filter)
      if (page && /^\d+$/.test(page) && Number(page)>1) params.set('page',page)
      return paths.tag(decode(a)) + (params.size ? '?' + params : '')
    }
    case 'feeds':
      return a && toInt(a) !== undefined && segments.length === 2 ? paths.customFeed('', a) : null
    case 'f':
      return a && b ? paths.customFeed(decode(a), decode(b)) : null
    case 'chat': {
      if (a === 'u' && b) return '/chat/@' + encodeURIComponent(decode(b))
      if (a === 'g' && toInt(b)) return paths.chat(toInt(b))
      if (a === 'c' && b && !c) return '/chat/~' + encodeURIComponent(decode(b))
      // Existing links also carry the numeric channel and message ids.
      if (!a) return paths.chat()
      if (a !== 'c') {
        const channel = toInt(a)
        if (channel && (segments.length === 2 || (segments.length === 3 && toInt(b)))) return paths.chat(channel, toInt(b))
        if (segments.length === 2 && /^[@~].+/.test(a)) return '/chat/' + a
        return null
      }
      const channelId = toInt(c)
      return channelId !== undefined ? paths.chat(channelId, toInt(segments[4])) : paths.chat()
    }
    case 'notifications':
      return paths.inbox()
    case 'search': {
      const params = new URLSearchParams()
      for (const key of ['q', 'sort', 'node', 'period']) {
        const value = url.searchParams.get(key)
        if (value) params.set(key, value)
      }
      const scope = url.searchParams.get('type') ?? url.searchParams.get('scope')
      if (scope && SEARCH_SCOPES.includes(scope as SearchScope)) params.set('scope', scope)
      return '/search' + (params.size ? '?' + params : '')
    }
    case 'apps': {
      // /apps · /apps/directory · /apps/{slug}. Installs, node tools and authoring stay on the web.
      if (!a || (a === 'directory' && segments.length === 2)) return paths.apps()
      if (segments.length === 2 && /^[a-z0-9][a-z0-9-]*$/.test(a) && !WEB_ONLY_APP_PATHS.has(a)) return paths.app(a)
      return null
    }
    default:
      return null
  }
}
