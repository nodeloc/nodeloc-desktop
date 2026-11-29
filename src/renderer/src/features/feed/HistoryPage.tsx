import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { History, Trash2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { apiRequest } from '../../api/client'
import { accountSettingsRequest } from '../../api/account-settings'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button, IconButton } from '../../components/Button'
import { NodeIcon } from '../../components/NodeIcon'
import { Spinner } from '../../components/Spinner'
import { formatRelativeTime } from '../../lib/format'
import { paths } from '../../lib/routes'
import { topicDetailState } from '../../lib/topic-detail-navigation'
import { useAuthState } from '../account/use-session'
import { memberNodeQuery } from '../social/member-nodes'
import { useDebouncedValue } from '../composer/use-debounced-value'
import { useVisitedTopics } from './visited-store'
import { TopicMiniList } from './TopicMiniList'
import shell from './TopicList.module.css'
import styles from './PersonalPages.module.css'

type Visit = {
  id: number
  kind: string
  state: string
  group: string
  viewed_at: string
  topic_id?: number
  topic_title?: string
  node_name?: string
  node_slug?: string
  node_color?: string
  author?: string
  read_post_number?: number
  reply_count?: number
}
type Page = { items: Visit[]; paused: boolean; retention_days: number; next_cursor?: string | null }
type Change =
  | { action: 'remove'; id: number }
  | { action: 'clear' }
  | { action: 'restore'; token: string }
  | { action: 'pause'; paused: boolean }

export function HistoryPage() {
  const { t, i18n } = useTranslation()
  const auth = useAuthState()
  const signedIn = auth.status === 'signedIn'
  const queryClient = useQueryClient()
  const location = useLocation()
  const describe = useErrorMessage()
  const [term, setTerm] = useState('')
  const [kind, setKind] = useState('all')
  const [undo, setUndo] = useState('')
  const q = useDebouncedValue(term.trim(), 220)
  const local = useVisitedTopics((s) => s.recent)
  const clearLocal = useVisitedTopics((s) => s.clearRecent)
  const history = useInfiniteQuery({
    queryKey: ['desk-history', auth.username, kind, q],
    enabled: signedIn,
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      apiRequest<Page>({ path: '/api/v1/history', query: { kind, q, cursor: pageParam, limit: 30 } }),
    getNextPageParam: (last) => last.next_cursor || undefined
  })
  const mutate = useMutation({
    mutationFn: (input: Change) => {
      if (input.action === 'pause')
        return accountSettingsRequest<{ undo?: string }>(auth.username, { history_paused: input.paused })
      if (input.action === 'restore')
        return apiRequest<{ undo?: string }>({
          method: 'POST',
          path: '/api/v1/history/restore',
          expectedUsername: auth.username,
          json: { undo: input.token }
        })
      return apiRequest<{ undo?: string }>({
        method: input.action === 'clear' ? 'POST' : 'DELETE',
        path: input.action === 'clear' ? '/api/v1/history/clear' : '/api/v1/history/' + input.id,
        expectedUsername: auth.username
      })
    },
    onSuccess: (res, input) => {
      if (input.action !== 'pause') setUndo(res?.undo ?? '')
      if (input.action === 'clear') void queryClient.invalidateQueries({ queryKey: memberNodeQuery(auth.username).queryKey })
      void queryClient.invalidateQueries({ queryKey: ['desk-history'] })
      void queryClient.invalidateQueries({ queryKey: ['recent-topics'] })
    }
  })
  const first = history.data?.pages[0]
  const items = history.data?.pages.flatMap((page) => page.items) ?? []
  const clear = () => {
    if (!window.confirm(t('deskFeed.confirmClear'))) return
    if (signedIn) mutate.mutate({ action: 'clear' })
    else clearLocal(undefined, [])
  }
  const groupName = (group: string) =>
    ({
      today: t('deskFeed.today'),
      yesterday: t('deskFeed.yesterday'),
      week: t('deskFeed.earlierWeek'),
      month: t('deskFeed.earlierMonth')
    })[group] ?? group
  return (
    <section className={shell.page}>
      <header className={shell.toolbar}>
        <h1 className={shell.title}>
          <History />
          {t('deskFeed.history')}
        </h1>
        <span className={shell.subtitle}>
          {[t('deskFeed.savedNote'), first && t('deskFeed.retention', { count: first.retention_days })]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <div className={shell.actions}>
          <input
            type="search"
            className={shell.search}
            aria-label={t('deskFeed.findHistory')}
            placeholder={t('deskFeed.findHistory')}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          {first && (
            <button
              className={styles.action}
              disabled={mutate.isPending}
              onClick={() => mutate.mutate({ action: 'pause', paused: !first.paused })}
            >
              {t(first.paused ? 'deskFeed.resumeHistory' : 'deskFeed.pauseHistory')}
            </button>
          )}
          <IconButton
            label={t('deskFeed.clearHistory')}
            onClick={clear}
            disabled={mutate.isPending || !(signedIn ? items.length : local.length)}
          >
            <Trash2 />
          </IconButton>
        </div>
      </header>
      {signedIn && (
        <div className={shell.nav}>
          {[
            ['all', 'deskFeed.all'],
            ['topic', 'deskFeed.topics'],
            ['node', 'nav.nodes']
          ].map(([value, label]) => (
            <button className={shell.tab} aria-pressed={kind === value} key={value} onClick={() => setKind(value)}>
              {t(label)}
            </button>
          ))}
        </div>
      )}
      {undo && (
        <div className={styles.undo}>
          <button
            className={styles.action}
            disabled={mutate.isPending}
            onClick={() => mutate.mutate({ action: 'restore', token: undo })}
          >
            {t('deskFeed.undo')}
          </button>
        </div>
      )}
      {mutate.error && (
        <div role="alert" className={styles.state}>
          {describe(mutate.error)}
        </div>
      )}
      <div className={shell.scroller}>
        {!signedIn ? (
          local.length ? (
            <TopicMiniList items={local.filter((n) => n.title.toLowerCase().includes(q.toLowerCase()))} />
          ) : (
            <p className={styles.state}>{t('deskFeed.emptyHistory')}</p>
          )
        ) : history.isPending ? (
          <div className={styles.state}>
            <Spinner />
          </div>
        ) : history.isError ? (
          <div className={styles.state}>
            {describe(history.error)}
            <Button onClick={() => void history.refetch()}>{t('common.retry')}</Button>
          </div>
        ) : !items.length ? (
          <p className={styles.state}>{t('deskFeed.emptyHistory')}</p>
        ) : (
          items.map((item, index) => {
            const to =
              item.state === 'ok'
                ? item.kind === 'topic' && item.topic_id
                  ? paths.topic(item.topic_id, item.read_post_number)
                  : item.node_slug
                    ? paths.node(item.node_slug)
                    : null
                : null
            const title =
              item.topic_title ??
              item.node_name ??
              t(item.state === 'deleted' ? 'deskFeed.deleted' : 'deskFeed.unavailable')
            return (
              <Fragment key={item.id}>
                {items[index - 1]?.group !== item.group && <h2 className={styles.section}>{groupName(item.group)}</h2>}
                <article className={styles.row}>
                  {item.author ? (
                    <Avatar username={item.author} size={34} />
                  ) : (
                    <NodeIcon name={item.node_name ?? '#'} color={item.node_color} size={34} />
                  )}
                  <div className={styles.copy}>
                    {to ? (
                      <Link to={to} state={item.kind === 'topic' ? topicDetailState(location) : undefined}>
                        {title}
                      </Link>
                    ) : (
                      <strong>{item.state === 'deleted' ? t('deskFeed.deleted') : t('deskFeed.unavailable')}</strong>
                    )}
                    <small>
                      {[
                        item.author,
                        item.node_slug && 'n/' + item.node_slug,
                        formatRelativeTime(item.viewed_at, i18n.language)
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <IconButton
                    label={t('common.delete')}
                    disabled={mutate.isPending}
                    onClick={() => mutate.mutate({ action: 'remove', id: item.id })}
                  >
                    <Trash2 />
                  </IconButton>
                </article>
              </Fragment>
            )
          })
        )}
        {signedIn && history.hasNextPage && (
          <div className={styles.footer}>
            <Button disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
              {t('nodes.loadMore')}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
