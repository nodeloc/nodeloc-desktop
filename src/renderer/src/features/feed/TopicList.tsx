import { CircleAlert, PenLine, LockKeyhole, MessagesSquare, RotateCw, WifiOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useFeedPreferences } from './use-feed-preferences'
import { useTranslation } from 'react-i18next'
import { DetailDrawerButton } from '../../layout/PanelControls'
import { Virtuoso } from 'react-virtuoso'
import { isApiErrorKind } from '../../api/client'
import { useCategoryIndex } from '../../api/site'
import type { TopicListItem } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Button, IconButton } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { useAuthState, useIsSignedIn, useRequireSignIn } from '../account/use-session'
import { useComposer } from '../composer/composer-store'
import type { ReadingMode } from './reading-mode-store'
import { ReadingModeSwitch } from './ReadingModeSwitch'
import { useEffectiveReadingMode } from './reading-mode-store'
import type { TopicListSource } from './topic-list-source'
import styles from './TopicList.module.css'
import { TopicItem } from './TopicItem'
import { TopicRowSkeleton } from './TopicRowSkeleton'
import { useNewTopics } from './use-new-topics'
import { useTopicList } from './use-topic-list'

interface TopicListProps {
  source: TopicListSource
  title: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  defaultMode?: ReadingMode
  filterTopic?: (topic: TopicListItem) => boolean
  publishedSince?: number
  filters?: ReactNode
  /** Replaces the visible title at the start of the toolbar (e.g. a node's view tabs); the title stays for assistive tech. */
  nav?: ReactNode
  /** Extra toolbar controls, placed before the reading mode switch. */
  actions?: ReactNode
  /** Rendered above the first topic, scrolling with the list (node banner, tag header…). */
  header?: ReactNode
  emptyTitle?: string
  /** Hide the node chip when every topic belongs to the same node. */
  showCategory?: boolean
}

interface ListContext {
  header?: ReactNode
  footer: ReactNode
}

const ListHeader = ({ context }: { context?: ListContext }): ReactNode => context?.header ?? null
const ListFooter = ({ context }: { context?: ListContext }): ReactNode => context?.footer ?? null

/** A virtualized, infinitely loading topic list with the standard toolbar and states. */
export function TopicList(props: TopicListProps): React.JSX.Element {
  const paginated = useFeedPreferences()?.topic_list_load === 'page'
  const { username } = useAuthState()
  return <TopicListBody key={JSON.stringify([username, props.source.key, paginated, props.publishedSince])} {...props} paginated={paginated} />
}

function TopicListBody({
  paginated,
  source,
  title,
  subtitle,
  icon,
  nav,
  actions,
  filters,
  header,
  emptyTitle,
  publishedSince,
  filterTopic,
  defaultMode = 'compact',
  showCategory = true
}: TopicListProps & { paginated: boolean }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const signedIn = useIsSignedIn()
  const signIn = useRequireSignIn()
  const [page, setPage] = useState(0)
  const list = useTopicList(source, paginated ? page : undefined)
  const showsNewTopics = source.path === '/api/v1/feed/personal' || (source.path === '/api/v1/topics' &&
    (!source.query?.sort || source.query.sort === 'fresh') && !source.query?.featured && source.key[1] !== 'unread')
  const updates = useNewTopics(source, !source.unansweredOnly && showsNewTopics && (!paginated || page === 0))
  const refresh = async (): Promise<void> => {
    const result = await list.refetch()
    if (!result.isError) { setPage(0); updates.acknowledge() }
  }
  const categories = useCategoryIndex()
  const mode = useEffectiveReadingMode(defaultMode)

  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = list
  const recent = publishedSince ? list.topics.filter(topic => Date.parse(topic.created_at) >= publishedSince) : list.topics
  const topics = filterTopic ? recent.filter(filterTopic) : recent
  const hasTopics = topics.length > 0

  const toolbar = (
    <header className={styles.toolbar}>
      <h1 className={styles.title}>
        {icon}
        {title}
      </h1>
      {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
      <div className={styles.actions}>
        <DetailDrawerButton />
        <ReadingModeSwitch currentMode={mode} />
        <IconButton data-refresh-topics label={t('feed.refresh')} onClick={() => void refresh()} disabled={list.isFetching}>
          {list.isRefetching && !isFetchingNextPage ? <Spinner size={18} /> : <RotateCw />}
        </IconButton>
        {actions}
      </div>
    </header>
  )

  const loadedPages = list.data?.pages.length ?? 0
  const nextPage = async (): Promise<void> => {
    if (page + 1 < loadedPages) setPage(page + 1)
    else if (hasNextPage && !isFetchingNextPage) {
      const result = await fetchNextPage()
      if (result.data && result.data.pages.length > page + 1) setPage(page + 1)
    }
  }

  let body: ReactNode
  if (list.isPending) {
    body = (
      <div className={styles.scroller}>
        {header}
        <TopicRowSkeleton count={10} />
      </div>
    )
  } else if (list.isError && !hasTopics) {
    const needsSignIn = isApiErrorKind(list.error, 'unauthorized', 'forbidden')
    body = (
      <div className={styles.scroller}>
        {header}
        <EmptyState
          icon={needsSignIn ? <LockKeyhole /> : isApiErrorKind(list.error, 'offline') ? <WifiOff /> : <CircleAlert />}
          title={needsSignIn ? t('feed.signInRequired') : errorMessage(list.error)}
          action={
            needsSignIn && !signedIn ? (
              <Button onClick={signIn}>{t('account.signIn')}</Button>
            ) : (
              <Button variant="primary" onClick={() => void list.refetch()}>
                {t('common.retry')}
              </Button>
            )
          }
        />
      </div>
    )
  } else if (!hasTopics) {
    body = (
      <div className={styles.scroller}>
        {header}
        <EmptyState
          icon={<MessagesSquare />}
          title={emptyTitle ?? t('feed.empty')}
          action={
            hasNextPage && !paginated ? (
              <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
                {t('nodes.loadMore')}
              </Button>
            ) : undefined
          }
        />
      </div>
    )
  } else {
    const footer = (
      <div className={styles.footer}>
        {isFetchingNextPage && <Spinner size={24} />}
        {!paginated && isFetchNextPageError && (
          <Button size="sm" onClick={() => void fetchNextPage()}>
            {t('feed.loadMoreFailed')} · {t('common.retry')}
          </Button>
        )}
        {!paginated && !hasNextPage && !isFetchNextPageError && <span className={styles.end}>{t('feed.end')}</span>}
      </div>
    )
    body = (
      <Virtuoso key={paginated ? page : 'scroll'}
        className={styles.scroller}
        data={topics}
        context={{ header, footer }}
        components={{ Header: ListHeader, Footer: ListFooter }}
        computeItemKey={(_index, topic) => topic.bookmark?.id ?? topic.id}
        increaseViewportBy={{ top: 400, bottom: 1200 }}
        endReached={() => {
          if (!paginated && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage()
        }}
        itemContent={(_index, topic) => (
          <div className={styles.item} data-mode={mode}>
            <TopicItem
              mode={mode}
              topic={topic}
              category={showCategory ? (categories?.byId.get(topic.category_id ?? -1) ?? topic.node) : undefined}
              author={topic.posters?.[0] ? list.users.get(topic.posters[0].user_id) : undefined}
            />
          </div>
        )}
      />
    )
  }

  return (
    <section className={styles.page}>
      {toolbar}
      {nav && <div className={styles.nav}>{nav}</div>}
      {filters}
      {updates.count > 0 && <button type="button" className={styles.newTopics} disabled={list.isFetching}
        onClick={() => void refresh()}>{t('feed.newTopics', { count: updates.count, amount: updates.count === 30 ? '30+' : updates.count })}</button>}
      {body}
      {paginated && loadedPages > 0 && <nav className={styles.pager} aria-label={t('feed.pagination')}>
        <Button size="sm" disabled={page === 0 || isFetchingNextPage} onClick={() => setPage(page - 1)}>{t('feed.previousPage')}</Button>
        <span>{page + 1}</span>
        <Button size="sm" disabled={isFetchingNextPage || (page + 1 >= loadedPages && !hasNextPage)} onClick={() => void nextPage()}>{t(isFetchNextPageError ? 'common.retry' : 'feed.nextPage')}</Button>
      </nav>}
    </section>
  )
}

export function ComposeTopicButton({
  categoryId,
  disabled
}: {
  categoryId?: number
  disabled?: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  const signIn = useRequireSignIn()
  return (
    <button
      type="button"
      className={styles.compose}
      disabled={disabled}
      onClick={() => {
        if (signIn()) useComposer.getState().openNewTopic(categoryId ? { categoryId } : {})
      }}
    >
      <PenLine />
      {t('deskFeed.write')}
    </button>
  )
}
