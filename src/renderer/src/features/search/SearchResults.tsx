import { ChevronRight, CircleAlert, Heart, Search, WifiOff } from 'lucide-react'
import { useOpenLink } from '../../lib/open-link'
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { topicDetailState } from '../../lib/topic-detail-navigation'
import { isApiErrorKind } from '../../api/client'
import { useCategoryIndex } from '../../api/site'
import type { BasicUser, Category, DirectoryApp } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { NodeIcon } from '../../components/NodeIcon'
import { Spinner } from '../../components/Spinner'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { formatCount, formatRelativeTime } from '../../lib/format'
import { paths, type SearchScope } from '../../lib/routes'
import { decodeHtmlEntities } from '../../lib/text'
import { Highlight } from './Highlight'
import styles from './SearchPage.module.css'
import { isSearchable, type PostQuery } from './search-query'
import type { SearchResult } from './types'
import {
  filterApps,
  useAppsDirectory,
  useNodeResults,
  useSearchPosts,
  type SearchNode,
  useUserSearch,
  useTagResults
} from './use-search'

/** Rows shown per section in the 全部 scope. */
const SECTION_LIMIT = 3
const APP_KINDS = ['game', 'applet', 'bot']

interface ScopeProps {
  /** The trimmed text the user typed, without filter syntax. */
  text: string
  terms: readonly string[]
}

interface PostScopeProps extends ScopeProps {
  /** Text plus filter syntax, as sent to the API. */
  query: PostQuery
  onOpenResult: () => void
}

// ---------------------------------------------------------------------------
// Scopes

export function AllResults({
  onScope,
  ...props
}: PostScopeProps & { onScope: (scope: SearchScope) => void }): React.JSX.Element {
  const { t } = useTranslation()
  const quick = useNodeResults(props.text, true)
  const nodes = quick.nodes.slice(0, SECTION_LIMIT)
  const users = quick.users.slice(0, SECTION_LIMIT)

  return (
    <>
      <ResultsHeader term={props.text} />
      {quick.isPending ? (
        <RowSkeleton kind="row" count={SECTION_LIMIT} />
      ) : (
        <>
          {nodes.length > 0 && (
            <section className={styles.section}>
              <SectionHeader title={t('search.scopes.nodes')} onViewAll={() => onScope('nodes')} />
              {nodes.map((node) => (
                <NodeRow key={node.slug} node={node} terms={props.terms} />
              ))}
            </section>
          )}
          {users.length > 0 && (
            <section className={styles.section}>
              <SectionHeader title={t('search.scopes.users')} onViewAll={() => onScope('users')} />
              {users.map((user) => (
                <UserRow key={user.username} user={user} terms={props.terms} />
              ))}
            </section>
          )}
        </>
      )}
      <PostResults
        {...props}
        heading={<SectionHeader title={t('search.scopes.topics')} onViewAll={() => onScope('topics')} />}
      />
    </>
  )
}

/** 帖子 and 媒体: post hits with infinite loading. */
export function PostResults({
  text,
  terms,
  query,
  onOpenResult,
  heading,
  scope = 'posts'
}: PostScopeProps & { heading?: ReactNode; scope?: 'topics' | 'posts' }): React.JSX.Element {
  const { t } = useTranslation()
  const search = useSearchPosts(query, scope)
  const categories = useCategoryIndex()
  const { results, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = search

  let body: ReactNode
  if (search.isPending) {
    body = <RowSkeleton kind="post" count={6} />
  } else if (search.isError && results.length === 0) {
    body = <ErrorState error={search.error} onRetry={() => void search.refetch()} />
  } else if (results.length === 0) {
    body = hasNextPage ? <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
      {t(isFetchNextPageError ? 'common.retry' : 'nodes.loadMore')}
    </Button> : <NoResults />
  } else {
    body = (
      <>
        {results.map((result) => (
          <PostRow
            key={result.post.id}
            result={result}
            category={result.topic?.category_id != null ? categories?.byId.get(result.topic.category_id) : undefined}
            terms={terms}
            onOpen={onOpenResult}
          />
        ))}
        <LoadMoreFooter
          hasNextPage={hasNextPage}
          isFetching={isFetchingNextPage}
          isError={isFetchNextPageError}
          fetchNextPage={() => void fetchNextPage()}
        />
      </>
    )
  }

  return (
    <section className={styles.section}>
      {heading ?? (
        <ResultsHeader term={text} count={search.isPending ? undefined : results.length} more={hasNextPage} />
      )}
      {body}
    </section>
  )
}

export function NodeResults({ text, terms }: ScopeProps): React.JSX.Element {
  const search = useNodeResults(text)
  const { nodes, isPending, isError, error, refetch } = search

  let body: ReactNode
  if (isPending) {
    body = <RowSkeleton kind="row" count={6} />
  } else if (nodes.length === 0 && isError) {
    body = <ErrorState error={error} onRetry={() => void refetch()} />
  } else if (nodes.length === 0) {
    body = <NoResults />
  } else {
    body = nodes.map((node) => <NodeRow key={node.slug} node={node} terms={terms} />)
  }

  return (
    <section className={styles.section}>
      <ResultsHeader term={text} count={isPending ? undefined : nodes.length} />
      {body}
      <LoadMoreFooter
        hasNextPage={search.hasNextPage}
        isFetching={search.isFetchingNextPage}
        isError={search.isFetchNextPageError}
        fetchNextPage={() => void search.fetchNextPage()}
      />
    </section>
  )
}

export function UserResults({ text, terms }: ScopeProps): React.JSX.Element {
  const search = useUserSearch(text)
  const { users, isPending, isError, error, refetch } = search

  let body: ReactNode
  if (isPending) {
    body = <RowSkeleton kind="row" count={6} />
  } else if (isError) {
    body = <ErrorState error={error} onRetry={() => void refetch()} />
  } else if (users.length === 0) {
    body = <NoResults />
  } else {
    body = users.map((user) => <UserRow key={user.username} user={user} terms={terms} />)
  }

  return (
    <section className={styles.section}>
      <ResultsHeader term={text} count={isPending || isError ? undefined : users.length} />
      {body}
      <LoadMoreFooter
        hasNextPage={search.hasNextPage}
        isFetching={search.isFetchingNextPage}
        isError={search.isFetchNextPageError}
        fetchNextPage={() => void search.fetchNextPage()}
      />
    </section>
  )
}

export function AppResults({ text, terms }: ScopeProps): React.JSX.Element {
  const { data, isPending, isError, error, refetch } = useAppsDirectory()
  const apps = useMemo(() => filterApps(data ?? [], text), [data, text])

  let body: ReactNode
  if (isPending) {
    body = <RowSkeleton kind="row" count={6} />
  } else if (isError) {
    body = <ErrorState error={error} onRetry={() => void refetch()} />
  } else if (apps.length === 0) {
    body = <NoResults />
  } else {
    body = apps.map((app) => <AppRow key={app.slug} app={app} terms={terms} />)
  }

  return (
    <section className={styles.section}>
      <ResultsHeader term={text} count={isPending || isError ? undefined : apps.length} />
      {body}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Rows

function PostRow({
  result,
  category,
  terms,
  onOpen
}: {
  result: SearchResult
  category?: Category
  terms: readonly string[]
  onOpen: () => void
}): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { post, topic } = result
  const location = useLocation()

  const open = (): void => {
    onOpen()
    navigate(paths.topic(post.topic_id, post.post_number), { state: topicDetailState(location) })
  }
  // Clicks on the node and author links keep their own behaviour.
  const onClick = (event: MouseEvent<HTMLElement>): void => {
    if ((event.target as Element).closest('a, button')) return
    open()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Enter' && event.target === event.currentTarget) open()
  }

  return (
    <article className={styles.post} tabIndex={0} onClick={onClick} onKeyDown={onKeyDown} aria-label={topic?.title}>
      <div className={styles.meta}>
        {category && (
          <Link to={paths.node(category.slug)} className={styles.category}>
            <span className={styles.categoryDot} style={{ background: `#${category.color}` }} />
            n/{category.slug}
          </Link>
        )}
        <Link to={paths.user(post.username)} className={styles.author}>
          <Avatar template={post.avatar_template} username={post.username} size={18} />
          {post.username}
        </Link>
        <time dateTime={post.created_at} title={new Date(post.created_at).toLocaleString(i18n.language)}>
          {formatRelativeTime(post.created_at, i18n.language)}
        </time>
        {post.post_number > 1 && (
          <span className={styles.floor}>{t('search.results.floor', { value: post.post_number })}</span>
        )}
        <span className={styles.likes} title={t('search.results.likes', { value: post.like_count })}>
          <Heart />
          {formatCount(post.like_count, i18n.language)}
        </span>
      </div>
      {topic && (
        <h3 className={styles.postTitle}>
          <Highlight text={topic.title} terms={terms} />
        </h3>
      )}
      {post.blurb && (
        <p className={styles.blurb}>
          <Highlight text={decodeHtmlEntities(post.blurb)} terms={terms} />
        </p>
      )}
    </article>
  )
}

/** Sections (no parent) open their node group; nodes open the node page. */
const nodeHref = (category: SearchNode): string =>
  category.id && !category.parent_category_id ? paths.nodeGroup(category.id) : paths.node(category.slug)

function NodeRow({ node, terms }: { node: SearchNode; terms: readonly string[] }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const description = node.description_text ?? node.description_excerpt
  return (
    <Link to={nodeHref(node)} className={styles.row}>
      <NodeIcon
        name={node.name}
        color={node.color}
        logo={node.uploaded_logo}
        logoDark={node.uploaded_logo_dark}
        size={36}
      />
      <span className={styles.rowBody}>
        <span className={styles.rowTitle}>
          <Highlight text={node.name} terms={terms} />
        </span>
        {description && <span className={styles.rowDescription}>{decodeHtmlEntities(description)}</span>}
      </span>
      {node.topic_count != null && (
        <span className={styles.rowMeta}>
          {t('search.results.topics', { value: formatCount(node.topic_count, i18n.language) })}
        </span>
      )}
    </Link>
  )
}

function UserRow({ user, terms }: { user: BasicUser; terms: readonly string[] }): React.JSX.Element {
  return (
    <Link to={paths.user(user.username)} className={styles.row}>
      <Avatar template={user.avatar_template} username={user.username} size={36} />
      <span className={styles.rowBody}>
        <span className={styles.rowTitle}>
          <Highlight text={user.name || user.username} terms={terms} />
        </span>
        {user.name && (
          <span className={styles.rowDescription}>
            @<Highlight text={user.username} terms={terms} />
          </span>
        )}
      </span>
    </Link>
  )
}

function AppRow({ app, terms }: { app: DirectoryApp; terms: readonly string[] }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const openLink = useOpenLink()
  return (
    <button type="button" className={styles.row} onClick={() => openLink('/apps/' + encodeURIComponent(app.slug))}>
      <NodeIcon
        name={app.name}
        logo={app.logo_url ? { id: app.id ?? 0, url: app.logo_url } : null}
        size={36}
        shape="square"
      />
      <span className={styles.rowBody}>
        <span className={styles.rowTitle}>
          <Highlight text={app.name} terms={terms} />
          {app.kind && APP_KINDS.includes(app.kind) && (
            <span className={styles.kind}>{t(`search.appKinds.${app.kind}`)}</span>
          )}
        </span>
        {app.description && (
          <span className={styles.rowDescription}>
            <Highlight text={app.description} terms={terms} />
          </span>
        )}
      </span>
      {app.installs_count != null && (
        <span className={styles.rowMeta}>
          {t('search.results.installs', { value: formatCount(app.installs_count, i18n.language) })}
        </span>
      )}
    </button>
  )
}

// ---------------------------------------------------------------------------
// States

function ResultsHeader({
  term,
  count,
  more = false
}: {
  term: string
  count?: number
  more?: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <header className={styles.resultsHeader}>
      <h2 className={styles.resultsTitle}>{t('search.results.header', { term })}</h2>
      {count !== undefined && (
        <span className={styles.resultsCount}>
          {t(more ? 'search.results.countMore' : 'search.results.count', { value: count })}
        </span>
      )}
    </header>
  )
}

function SectionHeader({ title, onViewAll }: { title: string; onViewAll: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <header className={styles.sectionHeader}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <Button variant="ghost" size="sm" onClick={onViewAll}>
        {t('search.results.viewAll')}
        <ChevronRight />
      </Button>
    </header>
  )
}

function NoResults({ description }: { description?: string }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={<Search />}
      title={t('search.results.empty')}
      description={description ?? t('search.results.emptyHint')}
    />
  )
}

/** Search is rate limited per IP, so 429 gets an explanation along with the retry. */
function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  return (
    <EmptyState
      icon={isApiErrorKind(error, 'offline') ? <WifiOff /> : <CircleAlert />}
      title={errorMessage(error)}
      description={isApiErrorKind(error, 'rateLimited') ? t('search.rateLimitedHint') : undefined}
      action={
        <Button variant="primary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      }
    />
  )
}

const LINE_WIDTHS = [0.82, 0.64, 0.9, 0.56, 0.74]

function RowSkeleton({ kind, count }: { kind: 'post' | 'row'; count: number }): React.JSX.Element {
  return (
    <SkeletonGroup className={styles.skeleton}>
      {Array.from({ length: count }, (_, index) =>
        kind === 'post' ? (
          <div key={index} className={styles.skeletonPost}>
            <SkeletonLine width={0.32} height={11} />
            <SkeletonLine width={LINE_WIDTHS[index % LINE_WIDTHS.length]} height={16} />
            <SkeletonLine width={0.95} height={12} />
            <SkeletonLine width={0.6} height={12} />
          </div>
        ) : (
          <div key={index} className={styles.skeletonRow}>
            <SkeletonCircle size={36} />
            <div className={styles.skeletonBody}>
              <SkeletonLine width={LINE_WIDTHS[index % LINE_WIDTHS.length] * 0.4} height={14} />
              <SkeletonLine width={0.6} height={11} />
            </div>
          </div>
        )
      )}
    </SkeletonGroup>
  )
}

interface LoadMoreFooterProps {
  hasNextPage: boolean
  isFetching: boolean
  isError: boolean
  fetchNextPage: () => void
}

/** Loads the next page as the footer nears the viewport; the button stays for keyboard users and retries. */
function LoadMoreFooter({ hasNextPage, isFetching, isError, fetchNextPage }: LoadMoreFooterProps): React.JSX.Element {
  const { t } = useTranslation()
  const footer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = footer.current
    // A failed page waits for the retry button, so a 429 isn't hammered.
    if (!element || !hasNextPage || isFetching || isError) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) fetchNextPage()
      },
      { rootMargin: '600px 0px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasNextPage, isFetching, isError, fetchNextPage])

  return (
    <div ref={footer} className={styles.footer}>
      {isFetching ? (
        <Spinner size={24} />
      ) : isError ? (
        <Button size="sm" onClick={fetchNextPage}>
          {t('search.results.loadMoreFailed')} · {t('common.retry')}
        </Button>
      ) : hasNextPage ? (
        <Button size="sm" onClick={fetchNextPage}>
          {t('search.results.loadMore')}
        </Button>
      ) : (
        <span className={styles.end}>{t('search.results.end')}</span>
      )}
    </div>
  )
}

export function TagResults({ text, terms }: ScopeProps): React.JSX.Element {
  const { t } = useTranslation()
  const tags = useTagResults(text)
  if (tags.isPending) return <RowSkeleton kind="row" count={4} />
  if (tags.isError) return <ErrorState error={tags.error} onRetry={() => void tags.refetch()} />
  const items = tags.data.pages.flatMap((page) => page.tags)
  if (!items.length) return <NoResults />
  return (
    <section>
      {items.map((tag) => (
        <Link className={styles.tagRow} key={tag.name} to={paths.tag(tag.name)}>
          <Highlight text={'#' + (tag.label || tag.name)} terms={terms} />
          <span>{t('search.results.topics', { value: tag.topic_count })}</span>
        </Link>
      ))}
      <LoadMoreFooter
        hasNextPage={tags.hasNextPage}
        isFetching={tags.isFetchingNextPage}
        isError={tags.isFetchNextPageError}
        fetchNextPage={() => void tags.fetchNextPage()}
      />
    </section>
  )
}

export function SearchDetailPanel(): React.JSX.Element | null {
  const [params] = useSearchParams()
  const text = (params.get('q') ?? '').trim()
  return isSearchable(text) && !params.has('node') ? <Related text={text} /> : null
}

function Related({ text }: { text: string }): React.JSX.Element | null {
  const { t } = useTranslation()
  const result = useNodeResults(text, true)
  if (result.isPending) return <RowSkeleton kind="row" count={3} />
  if (!result.nodes.length && !result.users.length && !result.tags.length) return null
  return (
    <div className={styles.related}>
      {!!result.nodes.length && (
        <section>
          <h2>{t('search.relatedNodes')}</h2>
          {result.nodes.slice(0, 4).map((node) => (
            <Link key={node.slug} to={nodeHref(node)}>
              <NodeIcon name={node.name} color={node.color} logo={node.uploaded_logo} size={22} />
              n/{node.slug}
            </Link>
          ))}
        </section>
      )}
      {!!result.tags.length && (
        <section>
          <h2>{t('search.relatedTags')}</h2>
          <div className={styles.chipSet}>
            {result.tags.slice(0, 6).map((tag) => (
              <Link key={tag.name} to={paths.tag(tag.name)}>
                {tag.label || tag.name}
              </Link>
            ))}
          </div>
        </section>
      )}
      {!!result.users.length && (
        <section>
          <h2>{t('search.relatedUsers')}</h2>
          {result.users.slice(0, 4).map((user) => (
            <Link key={user.username} to={paths.user(user.username)}>
              <Avatar username={user.username} template={user.avatar_template} size={28} />
              {user.name || user.username}
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
