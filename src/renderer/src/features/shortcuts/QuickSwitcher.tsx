import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { useDebouncedValue } from '../search/use-search'
import { Avatar } from '../../components/Avatar'
import {
  Compass,
  Moon,
  PenLine,
  FileText,
  Hash,
  House,
  Inbox,
  LayoutGrid,
  Mail,
  MessageCircle,
  MessagesSquare,
  Rss,
  Search,
  Settings
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useMatch, useNavigate } from 'react-router'
import { useCategoryIndex, useFeatures } from '../../api/site'
import { NodeIcon } from '../../components/NodeIcon'
import { paths } from '../../lib/routes'
import { useThemeSource } from '../../layout/ThemeSwitcher'
import { useComposer } from '../composer/composer-store'
import { useCurrentUser, useIsSignedIn, useRequireSignIn } from '../account/use-session'
import { resources, services } from '../../layout/SiteResources'
import { useOpenLink } from '../../lib/open-link'
import { useNode } from '../nodes/use-node'
import { settingsGroups } from '../settings/menu-labels'
import { useChatChannels } from '../chat/use-channels'
import { useRecentTopics } from '../feed/use-recent-topics'
import { useJoinedNodes } from '../social/use-joined-nodes'
import { useCustomFeeds, useFrequentNodes } from '../social/use-personal-nav'
import { bestScore } from './fuzzy'
import { Kbd } from './ShortcutHelpDialog'
import styles from './QuickSwitcher.module.css'
import { useShortcutsUi } from './shortcuts-store'

type GroupId = 'pages' | 'topics' | 'joined' | 'recentNodes' | 'channels' | 'feeds' | 'nodes' | 'users' | 'search' | 'actions'

interface SwitcherItem {
  key: string
  group: GroupId
  label: string
  detail?: string
  icon: ReactNode
  /** Also matched besides the label: slugs, usernames, English page names. */
  keywords?: string[]
  route: string
  command?: 'compose' | 'theme' | 'site'
}

/** Listing order when nothing is typed, and a tie-breaker when something is. */
const GROUP_ORDER: GroupId[] = [
  'joined',
  'nodes',
  'channels',
  'topics',
  'users',
  'pages',
  'recentNodes',
  'feeds',
  'search',
  'actions'
]
const GROUP_BONUS: Record<GroupId, number> = {
  pages: 40,
  topics: 30,
  joined: 30,
  recentNodes: 25,
  channels: 20,
  feeds: 20,
  nodes: 0,
  users: 15,
  actions: 20,
  search: -Infinity
}
/** Rows per group with an empty query. All nodes only appear once you type. */
const BROWSE_LIMIT: Partial<Record<GroupId, number>> = {
  topics: 6,
  joined: 8,
  recentNodes: 5,
  channels: 6,
  feeds: 5,
  nodes: 0
}
const RESULT_LIMIT = 40

/** Ctrl+K — jump to nodes, recent topics, chat channels and fixed pages by name. */
export function QuickSwitcher(): React.JSX.Element | null {
  const open = useShortcutsUi((state) => state.switcherOpen)
  if (!open) return null
  return createPortal(<SwitcherPanel />, document.body)
}

function useSwitcherItems(): SwitcherItem[] {
  const { t } = useTranslation()
  const signedIn = useIsSignedIn()
  const me = useCurrentUser()
  const nodeSlug = useMatch('/n/:slug/*')?.params.slug || ''
  const node = useNode(nodeSlug).data?.category
  const features = useFeatures()
  const categories = useCategoryIndex()
  const joined = useJoinedNodes().data?.communities
  const recentNodes = useFrequentNodes().data
  const { items: recentTopics } = useRecentTopics()
  const channels = useChatChannels().data
  const feeds = useCustomFeeds().data?.custom_feeds

  return useMemo(() => {
    const items: SwitcherItem[] = []
    const page = (key: string, route: string, icon: ReactNode, keywords: string[]): void => {
      items.push({
        key: `page:${key}`,
        group: 'pages',
        label: t(`shortcuts.switcher.pages.${key}`),
        icon,
        route,
        keywords
      })
    }
    page('home', paths.home(), <House />, ['home', 'latest', 'shouye'])
    if (signedIn) {
      page('inbox', paths.inbox(), <Inbox />, ['inbox', 'notifications', 'tongzhi'])
      page('messages', paths.messages(), <Mail />, ['messages', 'pm', 'sixin'])
      if (features?.chat !== false) page('chat', paths.chat(), <MessagesSquare />, ['chat', 'liaotian'])
    }
    page('nodes', paths.nodes(), <Compass />, ['nodes', 'browse', 'jiedian'])
    if (features?.apps !== false) page('apps', paths.apps(), <LayoutGrid />, ['apps', 'yingyong'])
    page('search', paths.search(), <Search strokeWidth={2.5} />, ['search', 'sousuo'])
    page('settings', paths.settings(), <Settings />, ['settings', 'preferences', 'shezhi'])

    const menu = (label: string, route: string, icon: ReactNode = <FileText />, keywords?: string[]) =>
      items.push({ key: 'menu:' + route, group: 'pages', route, label, icon, keywords })
    for (const [name, route] of [
      ['feed.filters.hot', paths.feed('hot')], ['nav.following', '/following/people'],
      ['feed.filters.bookmarks', paths.feed('bookmarks')], ['nav.history', '/history'], ['nav.drafts', '/drafts'],
      ['nav.rank', '/rank'], ['nav.games', '/games'], ['nav.tags', '/tags']
    ]) menu(t(name), route)
    if (signedIn) {
      for (const [name, route] of [['myNodes', '/my/nodes'], ['rep', '/achievements'], ['energy', '/energy'],
        ['trades', '/trades'], ['invite', '/invites']]) menu(t('settings.menu.' + name), route)
      if (me) menu(t('settings.menu.viewProfile'), paths.user(me.username))
      if (me?.can_review) menu(t('nodeMod.review'), paths.review())
      if (me?.can_enter_admin) menu(t('settings.menu.admin'), paths.admin())
      for (const group of me?.groups ?? []) if (group.has_messages) menu(group.name, paths.messages(group.name), <Mail />)
    }
    for (const section of settingsGroups.flatMap(([, sections]) => [...sections])) {
      menu(t('settings.menu.' + section), paths.settings() + '?tab=' + section, <Settings />)
    }
    if (nodeSlug && node) {
      menu(t('nav.allTopics'), paths.node(nodeSlug), <Hash />)
      menu(t('nav.rules'), paths.node(nodeSlug) + '/rules')
      menu(t('discover.events'), paths.node(nodeSlug) + '/events')
      menu(t('feed.filters.featured'), paths.node(nodeSlug, 'featured'))
      for (const tag of node.topicTags ?? []) menu(tag, paths.nodeTag(nodeSlug, tag), <Hash />)
      if (signedIn && node.can_edit_community) menu(t('nodeMod.manage'), paths.nodeMod(nodeSlug, 'review'))
    }
    for (const [key, route] of [...resources, ...services]) {
      items.push({ key: 'site:' + key, group: 'pages', label: t('nav.resources.' + key), route, command: 'site', icon: <Compass /> })
    }

    for (const topic of recentTopics) {
      items.push({
        key: `topic:${topic.id}`,
        group: 'topics',
        label: topic.title,
        icon: <FileText />,
        route: paths.topic(topic.id),
        keywords: [String(topic.id)]
      })
    }

    const nodeItem = (
      group: GroupId,
      node: {
        name: string
        slug: string
        color?: string
        uploaded_logo?: { id: number; url: string } | null
        uploaded_logo_dark?: { id: number; url: string } | null
      }
    ): SwitcherItem => ({
      key: `${group}:${node.slug}`,
      group,
      label: node.name,
      detail: node.slug,
      icon: (
        <NodeIcon
          name={node.name}
          color={node.color?.replace(/^#/, '')}
          logo={node.uploaded_logo}
          logoDark={node.uploaded_logo_dark}
          size={20}
        />
      ),
      route: paths.node(node.slug),
      keywords: [node.slug]
    })
    if (signedIn) {
      for (const node of joined ?? []) items.push(nodeItem('joined', node))
      for (const node of recentNodes ?? []) items.push(nodeItem('recentNodes', node))
    }

    if (signedIn && channels) {
      for (const channel of channels.publicChannels) {
        items.push({
          key: `channel:${channel.id}`,
          group: 'channels',
          label: channel.title,
          detail: channel.chatable?.name ?? undefined,
          icon: <Hash strokeWidth={2.5} />,
          route: paths.chat(channel.id),
          keywords: [channel.slug ?? '']
        })
      }
      for (const channel of channels.directChannels) {
        const usernames = channel.chatable?.users?.map((user) => user.username) ?? []
        items.push({
          key: `channel:${channel.id}`,
          group: 'channels',
          label: channel.title || usernames.join(', '),
          detail: t('shortcuts.switcher.directMessage'),
          icon: <MessageCircle />,
          route: channel.peer ? '/chat/@' + encodeURIComponent(channel.peer) : paths.chat(channel.id),
          keywords: usernames
        })
      }
    }

    for (const feed of (signedIn && feeds) || []) {
      items.push({
        key: `feed:${feed.id}`,
        group: 'feeds',
        label: feed.name,
        detail: feed.username,
        icon: <Rss strokeWidth={2.5} />,
        route: paths.customFeed(feed.username, feed.slug),
        keywords: [feed.slug]
      })
    }

    for (const category of categories?.list ?? []) {
      const parent = category.parent_category_id ? categories?.byId.get(category.parent_category_id) : undefined
      items.push({
        key: `nodes:${category.id}`,
        group: 'nodes',
        label: category.name,
        detail: parent ? parent.name : t('shortcuts.switcher.section'),
        icon: (
          <NodeIcon
            name={category.name}
            color={category.color}
            logo={category.uploaded_logo}
            logoDark={category.uploaded_logo_dark}
            size={20}
          />
        ),
        route: parent ? paths.node(category.slug) : paths.nodeGroup(category.id),
        keywords: [category.slug]
      })
    }

    return items
  }, [t, signedIn, me, nodeSlug, node, features, categories, joined, recentNodes, recentTopics, channels, feeds])
}

type Row = { type: 'header'; key: string; label: string } | { type: 'item'; item: SwitcherItem; index: number }

interface Suggestions {
  nodes: Array<{ slug: string; name: string; color: string }>
  topics: Array<{ id: number; title: string; node: { slug: string } }>
  users: Array<{ username: string; name: string; avatar?: string }>
}
function SwitcherPanel(): React.JSX.Element {
  const openLink = useOpenLink()
  const location = useLocation()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setOpen = useShortcutsUi((state) => state.setSwitcherOpen)
  const items = useSwitcherItems()
  const currentNode = useMatch('/n/:slug/*')?.params.slug
  const categories = useCategoryIndex()
  const signIn = useRequireSignIn()
  const { setSource } = useThemeSource()
  const [query, setQuery] = useState('')
  const settled = useDebouncedValue(query.trim(), 220)
  const suggestions = useQuery({
    queryKey: ['switcher-suggestions', settled],
    enabled: !!settled && !/^[>#]/.test(settled),
    queryFn: () => apiRequest<Suggestions>({ path: '/api/v1/search/suggest', query: { q: settled, limit: 4 } }),
    staleTime: 60_000
  }).data
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  // Focus the field, and give focus back to where it was on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    input.current?.focus()
    return () => previous?.focus?.({ preventScroll: true })
  }, [])

  const results = useMemo<SwitcherItem[]>(() => {
    const trimmed = query.trim()
    const seen = new Set<string>()
    const unique = (item: SwitcherItem): boolean => {
      if (seen.has(item.route)) return false
      seen.add(item.route)
      return true
    }

    const actions: SwitcherItem[] = [
      { group: 'actions', key: 'compose', route: '', command: 'compose', icon: <PenLine />,
        label: currentNode ? t('shortcuts.switcher.composeIn', { node: currentNode }) : t('deskFeed.write'), keywords: ['compose', 'post', '发帖'] },
      { group: 'actions', key: 'theme', route: '', command: 'theme', icon: <Moon />,
        label: t('shortcuts.switcher.toggleTheme'), keywords: ['light', 'dark', 'theme', '主题'] }
    ]
    if (!trimmed) {
      const counts = new Map<GroupId, number>()
      return [...items.filter((item) => {
        const used = counts.get(item.group) ?? 0
        const limit = BROWSE_LIMIT[item.group]
        if (limit !== undefined && used >= limit) return false
        if (!unique(item)) return false
        counts.set(item.group, used + 1)
        return true
      }), ...actions]
    }

    const prefix = trimmed.match(/^(n\/|@|#|>)/)?.[0]
    const needle = trimmed.slice(prefix?.length || 0).trim()
    const groups: Record<string, GroupId[]> = {
      'n/': ['nodes', 'joined', 'recentNodes'],
      '@': ['users'],
      '#': ['channels'],
      '>': ['pages']
    }
    if (prefix === '>') return actions.filter(item => !needle || bestScore(needle, [item.label, ...(item.keywords ?? [])]) !== null)
    const remote: SwitcherItem[] =
      suggestions && trimmed === settled
        ? [
            ...suggestions.nodes.map((node) => ({
              group: 'nodes' as const,
              key: 'suggest-node:' + node.slug,
              label: 'n/' + node.slug,
              detail: node.name,
              keywords: [node.name],
              route: paths.node(node.slug),
              icon: <NodeIcon name={node.name} color={node.color} size={26} />
            })),
            ...suggestions.topics.map((topic) => ({
              group: 'topics' as const,
              key: 'suggest-topic:' + topic.id,
              label: topic.title,
              detail: 'n/' + topic.node.slug,
              route: paths.topic(topic.id),
              icon: <FileText />
            })),
            ...suggestions.users.map((user) => ({
              group: 'users' as const,
              key: 'suggest-user:' + user.username,
              label: user.name || user.username,
              detail: '@' + user.username,
              keywords: [user.username],
              route: paths.user(user.username),
              icon: <Avatar username={user.username} template={user.avatar} size={26} />
            }))
          ]
        : []
    const ranked = [...remote, ...items]
      .filter((item) => !prefix || groups[prefix].includes(item.group))
      .map((item) => ({ item, score: !needle ? 1 : bestScore(needle, [item.label, ...(item.keywords ?? [])]) }))
      .filter((entry): entry is { item: SwitcherItem; score: number } => entry.score !== null)
      .sort((a, b) => b.score + GROUP_BONUS[b.item.group] - (a.score + GROUP_BONUS[a.item.group]))
      .map((entry) => entry.item)
      .filter(unique)
      .slice(0, RESULT_LIMIT)

    ranked.push({
      key: 'search',
      group: 'search',
      label: t('shortcuts.switcher.searchFor', { query: trimmed }),
      icon: <Search strokeWidth={2.5} />,
      route: paths.search(trimmed)
    })
    return prefix ? ranked : [...ranked, ...actions]
  }, [items, query, t, settled, suggestions, currentNode])

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = []
    let index = 0
    for (const group of GROUP_ORDER) {
      const members = results.filter((item) => item.group === group)
      if (members.length === 0) continue
      out.push({ type: 'header', key: `header:${group}`, label: t(`shortcuts.switcher.groups.${group}`) })
      for (const item of members) out.push({ type: 'item', item, index: index++ })
    }
    return out
  }, [results, t])

  const ordered = useMemo(() => rows.flatMap((row) => (row.type === 'item' ? [row.item] : [])), [rows])

  useEffect(() => setActive(0), [query])

  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, rows])

  const close = (): void => setOpen(false)
  const choose = (item: SwitcherItem | undefined): void => {
    if (!item) return
    close()
    if (item.command === 'theme') setSource(matchMedia('(prefers-color-scheme: dark)').matches ? 'light' : 'dark')
    else if (item.command === 'compose') {
      if (signIn()) useComposer.getState().openNewTopic({ categoryId: currentNode ? categories?.bySlug.get(currentNode)?.id : undefined })
    } else if (item.command === 'site') openLink(item.route)
    else navigate(item.route, { replace: location.pathname === '/settings' && item.route.split('?')[0] === '/settings' })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const count = ordered.length
    if (event.key === 'ArrowDown' || (event.key === 'n' && event.ctrlKey)) {
      event.preventDefault()
      if (count) setActive((value) => (value + 1) % count)
    } else if (event.key === 'ArrowUp' || (event.key === 'p' && event.ctrlKey)) {
      event.preventDefault()
      if (count) setActive((value) => (value - 1 + count) % count)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(ordered[active])
    } else if (event.key === 'Escape' || (event.key.toLowerCase() === 'k' && event.ctrlKey)) {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Tab') {
      event.preventDefault()
    }
  }

  const activeItem = ordered[active]

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('shortcuts.switcher.label')}
        data-quick-switcher=""
        onKeyDown={onKeyDown}
      >
        <div className={styles.inputRow}>
          <Search />
          <input
            ref={input}
            className={styles.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('shortcuts.switcher.placeholder')}
            spellCheck={false}
            role="combobox"
            aria-expanded="true"
            aria-controls="quick-switcher-list"
            aria-activedescendant={activeItem ? `quick-switcher-${activeItem.key}` : undefined}
          />
          <button type="button" className={styles.escape} onClick={close}>
            <Kbd>Esc</Kbd>
          </button>
        </div>
        <div ref={list} className={styles.list} id="quick-switcher-list" role="listbox">
          {rows.length === 0 && <p className={styles.empty}>{t('shortcuts.switcher.empty')}</p>}
          {rows.map((row) =>
            row.type === 'header' ? (
              <div key={row.key} className={styles.header} role="presentation">
                {row.label}
              </div>
            ) : (
              <button
                key={row.item.key}
                id={`quick-switcher-${row.item.key}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={row.index === active}
                data-active={row.index === active}
                className={styles.item}
                onMouseMove={() => {
                  if (row.index !== active) setActive(row.index)
                }}
                onClick={() => choose(row.item)}
              >
                <span className={styles.icon}>{row.item.icon}</span>
                <span className={styles.label}>{row.item.label}</span>
                {row.item.detail && <span className={styles.detail}>{row.item.detail}</span>}
                {row.index === active && <Kbd>Enter</Kbd>}
              </button>
            )
          )}
        </div>
        <footer className={styles.footer}>
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            {t('shortcuts.switcher.footer.navigate')}
          </span>
          <span>
            <Kbd>Enter</Kbd>
            {t('shortcuts.switcher.footer.open')}
          </span>
          <span className={styles.prefixes}>
            <Kbd>n/</Kbd>
            {t('search.scopes.nodes')} <Kbd>@</Kbd>
            {t('search.scopes.users')} <Kbd>#</Kbd>
            {t('chat.channels')} <Kbd>&gt;</Kbd>
            {t('shortcuts.switcher.groups.actions')}
          </span>
        </footer>
      </div>
    </div>
  )
}
