import { Route, Routes, useMatch, type Location } from 'react-router'
import { useTranslation } from 'react-i18next'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { ChatDetailPanel } from '../features/chat/ChatDetailPanel'
import { useChatStore } from '../features/chat/chat-store'
import { ComposerHost } from '../features/composer/ComposerHost'
import { TopicPage } from '../features/reader/TopicPage'
import { cx } from '../lib/cx'
import styles from './DetailPanel.module.css'
import { DeskFeedAside } from './RecentTopicsCard'
import { NodeMembersAside } from '../features/nodes/NodeMembersAside'
import { SearchDetailPanel } from '../features/search/SearchResults'

/**
 * Right-hand column: a topic opened from the main list, chat threads, or
 * recently viewed topics. A directly opened topic remains in the main column.
 */
export function useDetailKind() {
  const nodeMatch = useMatch('/n/:slug/*')
  const home = useMatch('/')
  const feed = useMatch('/feed/:filter')
  const customFeed = useMatch('/feeds/:id')
  const search = useMatch('/search')
  const chatMatch = useMatch('/chat/:channelId/*')
  if (chatMatch?.params.channelId) return { kind: 'chat', value: chatMatch.params.channelId } as const
  if (nodeMatch?.params.slug && !nodeMatch.params['*']?.startsWith('mod')) return { kind: 'node', value: nodeMatch.params.slug } as const
  if (home || customFeed || (feed && feed.params.filter !== 'bookmarks')) return { kind: 'feed' } as const
  if (search) return { kind: 'search' } as const
  return null
}

export function DetailPanel({ topicLocation, kind, open }: { topicLocation?: Location; kind: ReturnType<typeof useDetailKind>; open: boolean }): React.JSX.Element | null {
  const { t } = useTranslation()
  const chatThreadOpen = useChatStore((state) => state.thread !== null)
  if (topicLocation) {
    return (
      <aside
        className={cx(styles.panel, styles.topicPanel)}
        data-overlay="true"
        data-topic-detail="true"
        data-app-fullscreen-target="true"
        aria-label={t('reader.detailColumnLabel')}
      >
        <ErrorBoundary resetKey={`${topicLocation.pathname}${topicLocation.search}`}>
          <Routes location={topicLocation}>
            <Route path="/t/:topicId" element={<TopicPage />} />
            <Route path="/t/:topicId/:postNumber" element={<TopicPage />} />
          </Routes>
        </ErrorBoundary>
        <ErrorBoundary>
          <ComposerHost />
        </ErrorBoundary>
      </aside>
    )
  }

  let content: React.JSX.Element
  if (kind?.kind === 'chat') {
    content = <ChatDetailPanel channelId={kind.value} />
  } else if (kind?.kind === 'node') {
    content = <NodeMembersAside slug={kind.value} />
  } else if (kind?.kind === 'feed') {
    content = <DeskFeedAside />
  } else if (kind?.kind === 'search') {
    content = <SearchDetailPanel />
  } else return null

  return <aside id="desktop-detail-panel" tabIndex={-1} className={cx(styles.panel, kind.kind === 'search' && styles.searchPanel)}
    data-overlay={open || (kind.kind === 'chat' && chatThreadOpen)}>{content}</aside>
}
