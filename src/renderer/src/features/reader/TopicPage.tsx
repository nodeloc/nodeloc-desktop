import { ArrowLeft, CircleAlert, LockKeyhole, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { Virtuoso } from 'react-virtuoso'
import { ApiException, isApiErrorKind } from '../../api/client'
import { useSite } from '../../api/site'
import type { NestedSort, Post, TopicListItem, TopicView } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { NotFoundPage } from '../../layout/NotFoundPage'
import { paths } from '../../lib/routes'
import { useVisitedTopics } from '../feed/visited-store'
import { useReadTracker } from '../interactions/use-read-tracker'
import { ReaderSkeleton } from './ReaderSkeleton'
import { ReaderFrame } from './ReaderFrame'
import { useActiveTopic, useReaderSort } from './reader-store'
import { MoreRepliesRow, ReplyItem } from './ReplyItem'
import { SortSelect } from './SortSelect'
import { flattenThread, mergePosts, type ChildState, type ThreadRow } from './thread-tree'
import { TopicHeader } from './TopicHeader'
import styles from './TopicPage.module.css'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { topicBackgroundLocation } from '../../lib/topic-detail-navigation'
import { fetchChildren, useRelatedTopics, useNestedTopic, useTopicContext } from './use-topic'
import { useTopicRealtime } from './use-topic-realtime'

/** Stable empty list, so store updates don't fire on every render. */
const NO_TOPICS: TopicListItem[] = []

export function TopicPage(): React.JSX.Element {
  const { topicId: topicParam, postNumber: postParam } = useParams()
  const topicId = Number(topicParam)
  const postNumber = postParam ? Number(postParam) : undefined
  const markVisited = useVisitedTopics((state) => state.markVisited)

  useEffect(() => {
    if (Number.isInteger(topicId)) markVisited(topicId)
  }, [topicId, markVisited])

  if (!Number.isInteger(topicId) || (postParam && !Number.isInteger(postNumber))) return <NotFoundPage />

  return postNumber && postNumber > 1 ? (
    <FocusedThread key={`${topicId}-${postNumber}`} topicId={topicId} postNumber={postNumber} />
  ) : (
    <NestedTopic key={topicId} topicId={topicId} />
  )
}

// ---------------------------------------------------------------------------
// Shared thread state

function useThreadState(topicId: number, sort: NestedSort | null) {
  const { username } = useAuthState()
  const [toggles, setToggles] = useState<ReadonlyMap<number, boolean>>(new Map())
  const [childState, setChildState] = useState<Readonly<Record<number, ChildState>>>({})
  // Replies loaded on demand belong to one sort order; start over when it changes.
  const generation = useRef(0)
  const [childSort, setChildSort] = useState(sort)
  if (childSort !== sort) {
    generation.current++
    setChildSort(sort)
    setChildState({})
  }

  const toggle = useCallback((postId: number, collapsed: boolean) => {
    setToggles((current) => new Map(current).set(postId, collapsed))
  }, [])

  const loadChildren = useCallback(
    async (parent: Post, _depth: number) => {
      const generationAtStart = generation.current
      const state = childState[parent.id]
      if (state?.loading) return
      const loaded = state?.posts ?? parent.children ?? []
      const page = state?.nextPage ?? Math.max(0, ...loaded.map((post) => post.post_number))
      setChildState((current) => ({ ...current, [parent.id]: { posts: loaded, nextPage: page, loading: true, failed: false } }))
      try {
        const response = await fetchChildren(topicId, parent.post_number, page, username)
        if (generationAtStart !== generation.current) return
        setChildState((current) => {
          const state = current[parent.id]
          return {
            ...current,
            [parent.id]: {
              posts: mergePosts(state?.posts.length ? state.posts : (parent.children ?? []), response.children),
              nextPage: response.next,
              loading: false,
              failed: false
            }
          }
        })
      } catch {
        if (generationAtStart !== generation.current) return
        setChildState((current) => {
          const state = current[parent.id]
          return { ...current, [parent.id]: { posts: state?.posts ?? [], nextPage: page, loading: false, failed: true } }
        })
      }
    },
    [topicId, childState, username]
  )

  return { toggles, childState, toggle, loadChildren }
}

function usePublishActiveTopic(topic: TopicView | undefined, op: Post | undefined, related: TopicListItem[]): void {
  const set = useActiveTopic((state) => state.set)
  const clear = useActiveTopic((state) => state.clear)
  useEffect(() => {
    if (topic && op) set(topic, op, related)
  }, [topic, op, related, set])
  useEffect(() => {
    if (!topic) return
    return () => clear(topic.id)
  }, [topic, clear])
}

interface ListContext {
  header: ReactNode
  footer: ReactNode
}

const ListHeader = ({ context }: { context?: ListContext }): ReactNode => context?.header ?? null
const ListFooter = ({ context }: { context?: ListContext }): ReactNode => context?.footer ?? null

function ThreadList({
  topicId,
  rows,
  header,
  footer,
  topicOwnerId,
  highlightPostNumber,
  initialIndex,
  onToggle,
  onLoadChildren,
  onEndReached,
  notice,
  refreshing = false
}: {
  topicId: number
  rows: ThreadRow[]
  header: ReactNode
  footer: ReactNode
  topicOwnerId?: number
  highlightPostNumber?: number
  initialIndex?: number
  onToggle: (postId: number, collapsed: boolean) => void
  onLoadChildren: (parent: Post, depth: number) => void
  onEndReached?: () => void
  /** Floats over the top of the list (live update prompts). */
  notice?: ReactNode
  /** Re-sorting: the current replies stay, dimmed and inert, until the new order arrives. */
  refreshing?: boolean
}): React.JSX.Element {
  const tracked = useRef<HTMLDivElement>(null)
  useReadTracker(topicId, tracked)

  return (
    <div ref={tracked} className={styles.tracked} data-refreshing={refreshing} aria-busy={refreshing || undefined}>
      {notice}
      <Virtuoso
        className={styles.scroller}
        data={rows}
        context={{ header, footer }}
        components={{ Header: ListHeader, Footer: ListFooter }}
        computeItemKey={(_index, row) => row.key}
        increaseViewportBy={{ top: 800, bottom: 1600 }}
        initialTopMostItemIndex={initialIndex !== undefined ? { index: initialIndex, align: 'center' } : undefined}
        endReached={onEndReached}
        itemContent={(_index, row) =>
          row.type === 'post' ? (
            <ReplyItem
              row={row}
              topicOwnerId={topicOwnerId}
              highlighted={row.post.post_number === highlightPostNumber}
              onToggle={onToggle}
            />
          ) : (
            <MoreRepliesRow row={row} onLoad={onLoadChildren} onToggle={onToggle} />
          )
        }
      />
    </div>
  )
}

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const { topicId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const auth = useAuthState()
  const requireSignIn = useRequireSignIn()
  const target = error instanceof ApiException ? error.error.mergedInto : undefined
  if (target && target.topicId !== Number(topicId)) {
    return <Navigate to={paths.topic(target.topicId, target.postNumber)} replace state={location.state} />
  }
  const locked = isApiErrorKind(error, 'unauthorized', 'forbidden')
  if (isApiErrorKind(error, 'notFound') || locked) {
    const background = topicBackgroundLocation(location.state)
    const signIn = locked && auth.status !== 'signedIn'
    return <div className={styles.gone}>
      <span className={styles.goneIcon}>{locked ? <LockKeyhole /> : <CircleAlert />}</span>
      <h1>{t(signIn ? 'reader.signInRequired' : 'reader.unavailable')}</h1>
      {error instanceof ApiException && error.error.serverMessage && <p>{error.error.serverMessage}</p>}
      <div>{signIn && <Button variant="primary" onClick={requireSignIn}>{t('reader.signIn')}</Button>}
        <Button onClick={() => navigate(background ? background.pathname + background.search : paths.home())}>{t(background ? 'reader.backToList' : 'profile.backHome')}</Button>
      </div>
    </div>
  }
  return (
    <EmptyState
      icon={locked ? <LockKeyhole /> : isApiErrorKind(error, 'offline') ? <WifiOff /> : <CircleAlert />}
      title={locked ? t('reader.signInRequired') : errorMessage(error)}
      action={
        locked ? undefined : (
          <Button variant="primary" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Whole topic, nested replies

function NestedTopic({ topicId }: { topicId: number }): React.JSX.Element {
  const { t } = useTranslation()
  const sort = useReaderSort((state) => state.sort)
  const setSort = useReaderSort((state) => state.setSort)
  const threshold = useSite().data?.vote_collapse_score_threshold
  const nested = useNestedTopic(topicId, sort)
  const { toggles, childState, toggle, loadChildren } = useThreadState(topicId, sort)

  const firstPage = nested.data?.pages[0]
  const roots = useMemo(() => nested.data?.pages.flatMap((page) => page.roots) ?? [], [nested.data])
  const rows = useMemo(
    () => flattenThread(roots, { toggles, childState, collapseThreshold: threshold }),
    [roots, toggles, childState, threshold]
  )
  const related = useRelatedTopics(topicId, Boolean(firstPage)).data ?? NO_TOPICS
  usePublishActiveTopic(firstPage?.topic, firstPage?.op_post, related)
  const live = useTopicRealtime(firstPage?.topic)

  if (nested.isPending) {
    return (
      <ReaderFrame>
        <ReaderSkeleton />
      </ReaderFrame>
    )
  }
  if (!firstPage?.topic || !firstPage.op_post) {
    return (
      <ReaderFrame>
        <LoadError error={nested.error} onRetry={() => void nested.refetch()} />
      </ReaderFrame>
    )
  }

  const { topic, op_post: op } = firstPage
  const effectiveSort = sort ?? 'top'

  const footer = (
    <div className={styles.footer}>
      {nested.isFetchingNextPage && <Spinner size={24} />}
      {nested.isFetchNextPageError && (
        <Button size="sm" onClick={() => void nested.fetchNextPage()}>
          {t('reader.loadMoreFailed')} · {t('common.retry')}
        </Button>
      )}
      {!nested.hasNextPage && rows.length > 0 && <span className={styles.end}>{t('reader.endOfReplies')}</span>}
    </div>
  )

  return (
    <ReaderFrame topic={topic} op={op}>
    <ThreadList
      topicId={topicId}
      rows={rows}
      header={<TopicHeader topic={topic} op={op} controls={topic.posts_count > 1 ? <SortSelect value={effectiveSort} onChange={setSort} /> : undefined} repliesLoading={nested.isPlaceholderData} />}
      refreshing={nested.isPlaceholderData}
      footer={footer}
      topicOwnerId={op.user_id}
      notice={
        live.newReplies > 0 ? (
          <button type="button" className={styles.newReplies} onClick={live.acknowledge}>
            {t('reader.newReplies', { count: live.newReplies })}
          </button>
        ) : undefined
      }
      onToggle={toggle}
      onLoadChildren={(parent, depth) => void loadChildren(parent, depth)}
      onEndReached={() => {
        if (nested.hasNextPage && !nested.isPlaceholderData && !nested.isFetchingNextPage && !nested.isFetchNextPageError) {
          void nested.fetchNextPage()
        }
      }}
    />
    </ReaderFrame>
  )
}

// ---------------------------------------------------------------------------
// One reply's conversation (deep links to a post number)

function FocusedThread({ topicId, postNumber }: { topicId: number; postNumber: number }): React.JSX.Element {
  const { t } = useTranslation()
  const sort = useReaderSort((state) => state.sort)
  const threshold = useSite().data?.vote_collapse_score_threshold
  const context = useTopicContext(topicId, postNumber)
  const { toggles, childState, toggle, loadChildren } = useThreadState(topicId, sort)

  const data = context.data
  const related = useRelatedTopics(topicId, Boolean(data)).data ?? NO_TOPICS
  const rows = useMemo(() => {
    if (!data) return []
    const ancestors = data.ancestor_chain ?? []
    const ancestorRows: ThreadRow[] = ancestors.map((post, index) => ({
      type: 'post',
      key: `a${post.id}`,
      post,
      depth: index,
      ancestorIds: ancestors.slice(0, index).map((ancestor) => ancestor.id),
      // A single chain: each ancestor is the only one shown, and leads to the next row.
      continues: Array.from({ length: index }, () => false),
      hasChildren: true,
      collapsed: false,
      lowScore: false
    }))
    const thread = flattenThread([data.target_post], {
      toggles,
      childState,
      collapseThreshold: threshold,
      baseDepth: ancestors.length,
      baseAncestors: ancestors.map((ancestor) => ancestor.id)
    })
    return [...ancestorRows, ...thread]
  }, [data, toggles, childState, threshold])

  usePublishActiveTopic(data?.topic, data?.op_post, related)

  if (context.isPending) {
    return (
      <ReaderFrame>
        <ReaderSkeleton />
      </ReaderFrame>
    )
  }
  // If the post can't be focused (deleted, or no nested view), fall back to the whole topic.
  if (context.isError && isApiErrorKind(context.error, 'notFound') && !(context.error instanceof ApiException && context.error.error.mergedInto)) {
    return <NestedTopic topicId={topicId} />
  }
  if (context.isError || !data) {
    return (
      <ReaderFrame>
        <LoadError error={context.error} onRetry={() => void context.refetch()} />
      </ReaderFrame>
    )
  }

  const notice = (
    <div className={styles.focusNotice}>
      <span>{t('reader.focused', { postNumber })}</span>
      <Link to={paths.topic(topicId)} className={styles.focusLink}>
        <ArrowLeft />
        {t('reader.viewWholeTopic')}
      </Link>
    </div>
  )

  return (
    <ReaderFrame topic={data.topic} op={data.op_post}>
      <ThreadList
        topicId={topicId}
        rows={rows}
        header={<TopicHeader topic={data.topic} op={data.op_post} notice={notice} />}
        footer={<div className={styles.footer} />}
        topicOwnerId={data.op_post.user_id}
        highlightPostNumber={postNumber}
        initialIndex={Math.max(0, (data.ancestor_chain?.length ?? 0))}
        onToggle={toggle}
        onLoadChildren={(parent, depth) => void loadChildren(parent, depth)}
      />
    </ReaderFrame>
  )
}
