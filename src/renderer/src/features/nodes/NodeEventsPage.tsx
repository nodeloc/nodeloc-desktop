import { useQueries } from '@tanstack/react-query'
import { Ticket } from 'lucide-react'
import { apiRequest } from '../../api/client'
import type { TopicListItem } from '../../api/types'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { useComposer } from '../composer/composer-store'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { topicDetailState } from '../../lib/topic-detail-navigation'
import { DiscoverLayout } from '../discover/DiscoverLayout'
import listStyles from '../discover/Discover.module.css'
import { SpecialSummary } from '../feed/SpecialSummary'
import { categorySource } from '../feed/topic-list-source'
import { useTopicList } from '../feed/use-topic-list'
import { InlineRetry } from './NodeLoadError'
import styles from './NodeSidebar.module.css'
import { useNode } from './use-node'

export async function participatedIn(topic: TopicListItem, username: string): Promise<boolean> {
  if (topic.special?.kind === 'red_envelope') {
    const result = await apiRequest<{ red_envelope: { claims: { username: string }[] } }>({
      path: '/api/v1/topics/' + topic.id + '/red-envelope', expectedUsername: username
    })
    return result.red_envelope.claims.some(claim => claim.username.toLowerCase() === username.toLowerCase())
  }
  const postId = topic.op_post_id
  if (!postId) return false
  if (topic.special?.kind === 'lottery') {
    const result = await apiRequest<{ lottery: { my_tickets: number } }>({ path: '/api/v1/posts/' + postId + '/lottery', expectedUsername: username })
    return result.lottery.my_tickets > 0
  }
  const result = await apiRequest<{ polls: { voted: boolean }[] }>({ path: '/api/v1/posts/' + postId + '/polls', expectedUsername: username })
  return result.polls.some(poll => poll.voted)
}

export function NodeEventsPage(): React.JSX.Element {
  const { slug = '' } = useParams()
  const { t } = useTranslation()
  const loc = useLocation()
  const node = useNode(slug)
  const [state, setState] = useState<'open' | 'participated' | 'ended'>('open')
  const auth = useAuthState()
  const requireSignIn = useRequireSignIn()
  const list = useTopicList(categorySource(slug, 'latest'))
  const candidates = list.topics.filter(topic => topic.special && topic.special.kind !== 'trade')
  const participation = useQueries({ queries: state === 'participated' && auth.status === 'signedIn'
    ? candidates.map(topic => ({
      queryKey: ['node-event-participation', auth.username, topic.id, topic.special?.kind],
      queryFn: () => participatedIn(topic, auth.username!), staleTime: 60_000
    })) : [] })
  const events = candidates.filter((topic,i) => state === 'participated' ? participation[i]?.data === true : topic.special?.status === state)
  const pending = participation.some(query => query.isPending)
  const failed = participation.find(query => query.isError)

  return (
    <DiscoverLayout
      icon={<Ticket />}
      title={t('discover.events')}
      subtitle={t('discover.eventsNote')}
      tabs={
        <>
          {(['open', 'participated', 'ended'] as const).map((key) => (
            <button key={key} aria-pressed={state === key} onClick={() => { if (key !== 'participated' || requireSignIn()) setState(key) }}>
              {t(key === 'participated' ? 'nodeMod.participated' : 'discover.' + key)}
            </button>
          ))}
        </>
      }
      action={
        <div className={styles.compose}>{node.data && <Button variant="primary" size="sm" disabled={auth.status === 'signedIn' && node.data.category.permission === 0}
          onClick={() => { if (requireSignIn()) useComposer.getState().openNewTopic({ categoryId: node.data.category.id }) }}>{t('nodeMod.launch')}</Button>}</div>
      }
    >
      {events.map((topic) => (
        <Link key={topic.id} to={paths.topic(topic.id)} state={topicDetailState(loc)} className={styles.event}>
          <b>{topic.title}</b>
          {topic.special && <SpecialSummary value={topic.special} />}
        </Link>
      ))}
      {failed && <InlineRetry error={failed.error} onRetry={() => participation.filter(q => q.isError).forEach(q => void q.refetch())} />}
      {list.isError ? (
        <InlineRetry error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending || pending ? (
        <Spinner />
      ) : (
        !failed && events.length === 0 && <EmptyState title={t(list.hasNextPage ? 'discover.noLoadedEvents' : 'discover.empty')} />
      )}
      {list.hasNextPage && (
        <div className={listStyles.more}>
          <Button disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
            {t('discover.olderTopics')}
          </Button>
        </div>
      )}
    </DiscoverLayout>
  )
}
