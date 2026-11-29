import { Compass, Home, MessagesSquare, Plus } from 'lucide-react'
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { CreateNodeButton } from '../features/nodes/CreateNodeDialog'
import { useCategoryIndex } from '../api/site'
import type { NavigationNode } from '../features/social/member-nodes'
import { NodeIcon } from '../components/NodeIcon'
import { SkeletonCircle, SkeletonGroup } from '../components/Skeleton'
import { useAuthState } from '../features/account/use-session'
import { useChatUnreadTotals } from '../features/chat/use-channels'
import { isComposing, isModalOpen, isTextField } from '../features/shortcuts/keyboard'
import { useFrequentNodes } from '../features/social/use-personal-nav'
import { cx } from '../lib/cx'
import { paths } from '../lib/routes'
import styles from './NodeRail.module.css'

export function NodeRail(): React.JSX.Element {
  const { t } = useTranslation()
  const auth = useAuthState()
  const signedIn = auth.status === 'signedIn'
  const frequent = useFrequentNodes()

  return (
    <nav className={styles.rail} aria-label={t('nav.nodes')}>
      <RailLink
        to={paths.home()}
        label={t('nav.home')}
        matchPrefixes={[
          '/feed',
          '/tag',
          '/feeds',
          '/history',
          '/drafts',
          '/rank',
          '/tags',
          '/following',
          '/games',
          '/invites',
          '/trades',
          '/points',
          '/achievements'
        ]}
      >
        <Home aria-hidden="true" />
      </RailLink>
      <div className={styles.divider} />
      {signedIn && !!auth.username && (frequent.isPending || (frequent.isSuccess && frequent.data.length > 0)) && <>
        <div className={styles.nodes} role="group" aria-label={t('social.frequentNodes')}>
          {frequent.isPending ? (
            <SkeletonGroup className={styles.skeleton}>
              {[0, 1, 2].map(index => <SkeletonCircle key={index} size={48} />)}
            </SkeletonGroup>
          ) : <RailNodeList key={auth.username} nodes={frequent.data} account={auth.username} />}
        </div>
        <div className={styles.divider} />
      </>}
      <CreateNodeButton className={styles.item}>
        <span className={styles.icon}>
          <Plus />
        </span>
      </CreateNodeButton>
      <RailLink to={paths.nodes()} label={t('nav.browseNodes')}>
        <Compass />
      </RailLink>
      {signedIn && <ChatRailLink />}
    </nav>
  )
}

function ChatRailLink(): React.JSX.Element {
  const { t } = useTranslation()
  const { unread, mentions } = useChatUnreadTotals()
  const badge =
    mentions > 0 ? (
      <span className={styles.badge}>{mentions > 99 ? '99+' : mentions}</span>
    ) : unread > 0 ? (
      <span className={styles.dot} />
    ) : undefined
  return (
    <RailLink to={paths.chat()} label={t('nav.chat')} matchPrefixes={['/chat']} badge={badge}>
      <MessagesSquare />
    </RailLink>
  )
}

const railNodeType = 'application/x-nodeloc-node'

function RailNodeList({ nodes, account }: { nodes: NavigationNode[]; account: string }): React.JSX.Element {
  const { t } = useTranslation()
  const directory = useCategoryIndex()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const storageKey = 'layout.frequentNodeOrder.' + account
  const [order, setOrder] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      return Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string') : []
    } catch {
      return []
    }
  })
  const ordered = useMemo(() => {
    const ranks = new Map(order.map((slug, i) => [slug, i]))
    return [...nodes].sort((a, b) => (ranks.get(a.slug) ?? Infinity) - (ranks.get(b.slug) ?? Infinity))
  }, [nodes, order])

  useEffect(() => {
    const switchNode = (event: KeyboardEvent): void => {
      if (
        !event.altKey ||
        event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented ||
        !['ArrowUp', 'ArrowDown'].includes(event.key) ||
        isTextField(event.target) ||
        isComposing(event) ||
        isModalOpen() ||
        document.querySelector('[data-quick-switcher]') ||
        !ordered.length
      )
        return
      event.preventDefault()
      const current = ordered.findIndex(
        (node) => pathname === paths.node(node.slug) || pathname.startsWith(paths.node(node.slug) + '/')
      )
      const step = event.key === 'ArrowUp' ? -1 : 1
      const index =
        current < 0 ? (step > 0 ? 0 : ordered.length - 1) : (current + step + ordered.length) % ordered.length
      navigate(paths.node(ordered[index].slug))
    }
    window.addEventListener('keydown', switchNode)
    return () => window.removeEventListener('keydown', switchNode)
  }, [ordered, pathname, navigate])

  const reorder = (moving: string, target: string): void => {
    if (moving === target || !ordered.some(node => node.slug === moving)) return
    const slugs = ordered.map((node) => node.slug)
    const targetIndex = slugs.indexOf(target)
    const next = slugs.filter((slug) => slug !== moving)
    next.splice(targetIndex, 0, moving)
    setOrder(next)
    localStorage.setItem(storageKey, JSON.stringify(next))
  }
  const drop = (event: DragEvent, target: string): void => {
    event.preventDefault()
    reorder(event.dataTransfer.getData(railNodeType), target)
  }
  return (
    <>
      {ordered.map((node, index) => (
        <div
          key={node.slug}
          className={styles.railNode}
          draggable
          onKeyDown={event => {
            if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
              (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
            event.preventDefault()
            const target = ordered[index + (event.key === 'ArrowUp' ? -1 : 1)]
            const link = event.currentTarget.querySelector('a')
            if (target) {
              reorder(node.slug, target.slug)
              requestAnimationFrame(() => link?.focus({ preventScroll: true }))
            }
          }}
          onDragStart={(event) => {
            event.dataTransfer.setData(railNodeType, node.slug)
            event.dataTransfer.effectAllowed = 'move'
          }}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes(railNodeType)) event.preventDefault()
          }}
          onDrop={(event) => drop(event, node.slug)}
        >
          <RailLink to={paths.node(node.slug)} label={node.name} end={false} plain reorderHint={t('nav.reorderNode')}>
            <NodeIcon name={node.name} color={node.color.replace(/^#/, '')}
              logo={directory?.bySlug.get(node.slug)?.uploaded_logo}
              logoDark={directory?.bySlug.get(node.slug)?.uploaded_logo_dark}
              size={48} shape="circle" className={styles.nodeIcon} />
          </RailLink>
        </div>
      ))}
    </>
  )
}

interface RailLinkProps {
  reorderHint?: string
  to: string
  label: string
  children: ReactNode
  end?: boolean
  /** Node logos fill the whole circle instead of sitting on a tinted chip. */
  plain?: boolean
  /** Extra path prefixes that also count as this item being active. */
  matchPrefixes?: string[]
  /** Unread indicator on the icon's corner. */
  badge?: ReactNode
}

function RailLink({
  to,
  label,
  children,
  end = true,
  plain = false,
  matchPrefixes = [],
  badge, reorderHint
}: RailLinkProps): React.JSX.Element {
  const { pathname } = useLocation()
  const prefixActive = matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  return (
    <NavLink
      to={to}
      end={end}
      title={reorderHint ? label + ' · ' + reorderHint : label}
      aria-keyshortcuts={reorderHint ? 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined}
      aria-label={label}
      className={({ isActive }) => cx(styles.item, (isActive || prefixActive) && styles.active, plain && styles.plain)}
    >
      <span className={styles.pill} aria-hidden="true" />
      <span className={styles.icon}>{children}</span>
      {badge}
    </NavLink>
  )
}
