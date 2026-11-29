import { useInfiniteQuery } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { apiRequest } from '../../api/client'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { InlineRetry } from '../nodes/NodeLoadError'
import { DiscoverLayout } from './DiscoverLayout'
import styles from './Discover.module.css'

interface Standing {
  rank: number
  username: string
  name?: string
  avatar_url?: string
  tier_name?: string
  value: number
  week_gain?: number
  me?: boolean
}
interface Ranking {
  users: Standing[]
  next_page?: number | null
  me?: { rank: number; gap: number }
  updated_at?: string
}
const periods = ['all', 'week', 'month'] as const
const tabs = ['wealth', 'reputation', 'activity', 'invites'] as const

export function RankPage(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const period = periods.find((p) => p === params.get('period')) ?? 'all'
  const [tab, setTab] = useState<(typeof tabs)[number]>('wealth')
  const auth = useAuthState()
  const signIn = useRequireSignIn()
  const member = auth.status === 'signedIn'
  const inviteGuest = tab === 'invites' && !member
  const result = useInfiniteQuery({
    queryKey: ['energy-rank', tab, period, auth.username],
    initialPageParam: 1,
    enabled: !inviteGuest,
    queryFn: async ({ pageParam }): Promise<Ranking> => {
      if (tab === 'activity') {
        const { users } = await apiRequest<{ users: Array<Standing & { replies: number; topics: number }> }>({
          path: '/api/v1/leaderboards/posting',
          query: { period: 'week', limit: 100 }
        })
        return { users: users.map((u) => ({ ...u, value: u.replies })) }
      }
      if (tab === 'invites') {
        const { overview } = await apiRequest<{ overview: { board: Array<Standing & { effective: number }> } }>({
          path: '/api/v1/invites/me',
          expectedUsername: auth.username
        })
        return { users: overview.board.map((u) => ({ ...u, value: u.effective })) }
      }
      return apiRequest<Ranking>({ path: '/api/v1/points/leaderboard', query: { period, page: pageParam, limit: 30 } })
    },
    getNextPageParam: (page) => page.next_page
  })
  const rows = result.data?.pages.flatMap((page) => page.users) ?? []
  const podium = rows.slice(0, 3).sort((a, b) => (a.rank === 2 ? 0 : a.rank) - (b.rank === 2 ? 0 : b.rank))
  const info = result.data?.pages[0]
  const unit = (value: number) =>
    t(
      tab === 'invites'
        ? 'deskAccount.friendCount'
        : tab === 'activity'
          ? 'deskAccount.repliesCount'
          : 'deskAccount.energyCount',
      { count: value }
    )
  return (
    <DiscoverLayout
      icon={<Trophy />}
      title={t('nav.rank')}
      subtitle={
        info?.updated_at
          ? t('deskAccount.updatedAt', { time: new Date(info.updated_at).toLocaleString(i18n.language) })
          : undefined
      }
      tabs={tabs.map((k) => (
        <button
          type="button"
          key={k}
          disabled={k === 'reputation'}
          title={k === 'reputation' ? t('deskAccount.unavailableBoard') : undefined}
          aria-pressed={k === tab}
          onClick={() => setTab(k)}
        >
          {t('deskAccount.boards.' + k)}
        </button>
      ))}
    >
      {tab === 'wealth' && (
        <div className={styles.periods}>
          {periods.map((k) => (
            <button key={k} aria-pressed={k === period} onClick={() => setParams(k === 'all' ? {} : { period: k })}>
              {t('discover.' + k)}
            </button>
          ))}
        </div>
      )}
      {inviteGuest ? (
        <Button onClick={() => signIn()}>{t('account.signIn')}</Button>
      ) : (
        <>
          {!!podium.length && (
            <div className={styles.podium}>
              {podium.map((u) => (
                <Link key={u.username} to={paths.user(u.username)} data-rank={u.rank}>
                  <Avatar username={u.username} template={u.avatar_url} size={46} />
                  <strong>{u.name || u.username}</strong>
                  <span>{unit(u.value)}</span>
                  <b>{u.rank}</b>
                </Link>
              ))}
            </div>
          )}
          {rows.length > 3 && (
            <div className={styles.ranks}>
              {rows.slice(3).map((u) => (
                <Link key={u.username} to={paths.user(u.username)} className={styles.row}>
                  <span className={styles.position}>{u.rank}</span>
                  <Avatar username={u.username} template={u.avatar_url} size={32} />
                  <span className={styles.copy}>
                    <b>
                      {u.name || u.username}
                      {u.me && ' · ' + t('deskAccount.me')}
                    </b>
                    <small>{u.tier_name}</small>
                  </span>
                  <span className={styles.value}>
                    {unit(u.value)}
                    {tab === 'wealth' && u.week_gain != null && (
                      <small>{t('deskAccount.weekGain', { count: u.week_gain })}</small>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          )}
          {tab === 'wealth' && info?.me && (
            <div className={styles.rankMine}>
              <span>
                {info.me.rank ? t('deskAccount.myRank', { rank: info.me.rank }) : t('deskAccount.unranked')}
                {info.me.gap > 0 && ' · ' + t('deskAccount.rankGap', { count: info.me.gap })}
              </span>
              <Link to="/energy">{t('deskAccount.goEnergy')}</Link>
            </div>
          )}
          {result.isError ? (
            <InlineRetry error={result.error} onRetry={() => void result.refetch()} />
          ) : result.isPending ? (
            <Spinner />
          ) : (
            !rows.length && <EmptyState title={t('discover.empty')} />
          )}
          {result.hasNextPage && (
            <div className={styles.more}>
              <Button disabled={result.isFetching} onClick={() => void result.fetchNextPage()}>
                {t('discover.loadMore')}
              </Button>
            </div>
          )}
        </>
      )}
    </DiscoverLayout>
  )
}
