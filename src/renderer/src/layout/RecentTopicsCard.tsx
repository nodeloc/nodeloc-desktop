import { useQuery } from '@tanstack/react-query'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useMatch } from 'react-router'
import { apiRequest } from '../api/client'
import { useSite } from '../api/site'
import { nodeSummary } from '../api/v1-nodes'
import { NodeIcon } from '../components/NodeIcon'
import { CheckInButton } from '../features/account/CheckInButton'
import { useCurrentUser, useRequireSignIn } from '../features/account/use-session'
import { CustomFeedActions } from '../features/custom-feeds/CustomFeedActions'
import { useCustomFeedDetail } from '../features/custom-feeds/use-custom-feeds'
import { useTopicList } from '../features/feed/use-topic-list'
import { feedSource } from '../features/feed/topic-list-source'
import { JoinButton } from '../features/nodes/JoinButton'
import { formatCount } from '../lib/format'
import { paths } from '../lib/routes'
import { topicDetailState } from '../lib/topic-detail-navigation'
import styles from './RecentTopicsCard.module.css'

function CustomAside({ id }: { id: string }) {
  const { t } = useTranslation()
  const { data } = useCustomFeedDetail('', id)
  if (!data) return null
  return (
    <div className={styles.memberList}>
      <strong>{data.name}</strong>
      <p>
        {t(data.private ? 'deskFeed.privateFeed' : 'deskFeed.publicFeed')} · {data.node_count} {t('nav.nodes')}
      </p>
      {data.description && <p>{data.description}</p>}
      <h2>{t('deskFeed.feedNodes')}</h2>
      {data.nodes?.map((node) => (
        <Link key={node.slug} to={paths.node(node.slug)} className={styles.member}>
          <NodeIcon name={node.name} color={node.color} logo={node.uploaded_logo} size={28} shape="square" />
          n/{node.slug}
        </Link>
      ))}
      {data.can_edit && <CustomFeedActions username={data.username} slug={id} inline />}
    </div>
  )
}

function CommunityAside() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const user = useCurrentUser()
  const signIn = useRequireSignIn()
  const check = useQuery({
    queryKey: ['checkin', user?.id],
    enabled: !!user,
    queryFn: () =>
      apiRequest<{ checked_in_today: boolean; streak?: number; today_points?: number }>({ path: '/api/v1/checkin' })
  })
  const site = useSite()
  const nodes =
    site.data?.categories
      .filter((n) => n.parent_category_id)
      .sort((a, b) => (b.member_count ?? 0) - (a.member_count ?? 0))
      .slice(0, 5) ?? []
  const hot = useTopicList(feedSource('hot')).topics.slice(0, 4)
  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.checkRow}>
          <span className={styles.calendar}>
            <CalendarDays size={23} />
          </span>
          <div className={styles.checkText}>
            <strong>
              {t(
                !user ? 'deskFeed.checkIn' : check.data?.checked_in_today ? 'deskFeed.checked' : 'deskFeed.checkState'
              )}
            </strong>
            {check.data && (
              <small>
                {[
                  check.data.streak == null ? '' : t('deskFeed.streak', { count: check.data.streak }),
                  check.data.today_points == null ? '' : t('deskFeed.reward', { points: check.data.today_points })
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
          </div>
          {user ? (
            <CheckInButton userId={user.id} />
          ) : (
            <button type="button" className={styles.signIn} onClick={() => signIn()}>
              {t('account.signIn')}
            </button>
          )}
        </div>
      </section>
      {nodes.length > 0 && (
        <section className={styles.card}>
          <h2>{t('deskFeed.hotNodes')}</h2>
          {nodes.map((n) => (
            <div key={n.id} className={styles.nodeRow}>
              <Link to={paths.node(n.slug)}>
                <NodeIcon name={n.name} color={n.color} logo={n.uploaded_logo} size={30} shape="square" />
                <span>
                  <b>n/{n.slug}</b>
                  <small>{t('nodes.members', { value: formatCount(n.member_count ?? 0, i18n.language) })}</small>
                </span>
              </Link>
              <JoinButton node={nodeSummary(n)} size="sm" />
            </div>
          ))}
        </section>
      )}
      {hot.length > 0 && (
        <section className={styles.card}>
          <h2>{t('deskFeed.hotTopics')}</h2>
          {hot.map((topic, index) => (
            <Link
              key={topic.id}
              className={styles.trending}
              to={paths.topic(topic.id)}
              state={topicDetailState(location)}
            >
              <b>{index + 1}</b>
              <span>
                {topic.title}
                <small>{t('feed.replies', { count: topic.reply_count })}</small>
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}

export function DeskFeedAside() {
  const native = useMatch('/feeds/:id')
  const previous = useMatch('/f/:username/:id')
  const id = native?.params.id ?? previous?.params.id
  return id ? <CustomAside id={id} /> : <CommunityAside />
}

export const RecentTopicsCard = DeskFeedAside
