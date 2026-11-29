import { Dialog } from '../../components/Dialog'
import { useComposer } from '../composer/composer-store'
import { useState } from 'react'
import { Award, LockKeyhole, Pin } from 'lucide-react'
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { IconButton } from '../../components/Button'
import { LoadState, Metrics, More, ReferenceLink, TableLabels } from './AccountPanelParts'
import styles from './DeskAccount.module.css'

interface Badge {
  key: string
  name: string
  description: string
  tier_name: string
  target: number
  current: number
  reputation: number
  unlocked_at?: string
  holder_share?: number
  unlocked: boolean
  pinned: boolean
  how: string
}
interface Overview {
  achievements: Badge[]
  unlocked_count: number
  total: number
  reputation: number
  showcase: string[]
  max_showcase: number
}
interface Reputation {
  reputation: number
  tier_name: string
  needed: number
  progress: number
  week: number
}
interface TaskOverview {
  tasks: {
    key: string
    period: string
    title: string
    progress: number
    target: number
    done: boolean
    energy: number
    reputation: number
    cta?: string
    href?: string
    compose?: boolean
  }[]
  week_reputation: number
  week_cap: number
  reputation_eligible: boolean
}
interface Ledger {
  items: {
    id: number
    source: string
    amount: number
    status?: string
    title?: string
    url?: string
    memo?: string
    created_at: string
  }[]
  next?: string
}

export function AchievementsPage({ username }: { username: string }) {
  const { t, i18n } = useTranslation()
  const [badgeKey, setBadgeKey] = useState('')
  const tasks = useQuery({
    queryKey: ['desk-account', username, 'tasks'],
    queryFn: () => apiRequest<TaskOverview>({ path: '/api/v1/me/tasks', expectedUsername: username })
  })
  const client = useQueryClient()
  const describe = useErrorMessage()
  const [filter, setFilter] = useState('all')
  const key = ['desk-account', username, 'achievements']
  const badges = useQuery({ queryKey: key, queryFn: () => apiRequest<Overview>({ path: '/api/v1/achievements' }) })
  const rep = useQuery({
    queryKey: ['desk-account', username, 'reputation'],
    queryFn: () => apiRequest<Reputation>({ path: '/api/v1/me/reputation' })
  })
  const ledger = useInfiniteQuery({
    queryKey: ['desk-account', username, 'rep-ledger'],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      apiRequest<Ledger>({ path: '/api/v1/me/reputation/ledger', query: { before: pageParam || undefined } }),
    getNextPageParam: (p) => p.next || undefined
  })
  const pin = useMutation({
    mutationFn: (b: Badge) =>
      apiRequest({
        path: '/api/v1/achievements/' + encodeURIComponent(b.key) + '/pin',
        method: b.pinned ? 'DELETE' : 'PUT'
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: key })
      void client.invalidateQueries({ queryKey: ['profile', username] })
    }
  })
  if (!badges.data || !rep.data)
    return (
      <LoadState
        error={badges.error || rep.error}
        retry={() => {
          void badges.refetch()
          void rep.refetch()
        }}
      />
    )
  const shown = badges.data.achievements.filter((b) => filter === 'all' || b.unlocked === (filter === 'earned'))
  const selected = badges.data.achievements.find((b) => b.key === badgeKey)
  const items = ledger.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <div className={styles.body}>
      <div className={styles.card}>
        <Metrics
          items={[
            [t('deskAccount.reputation'), rep.data.reputation],
            [t('deskAccount.tier'), rep.data.tier_name],
            [t('deskAccount.badges'), badges.data.unlocked_count + ' / ' + badges.data.total],
            [t('deskAccount.weekly'), rep.data.week]
          ]}
        />
        {rep.data.needed > 0 && (
          <div className={styles.progress}>
            {t('deskAccount.nextNeeded', { count: rep.data.needed })}
            <progress aria-label={t('deskAccount.progress')} max="1" value={rep.data.progress} />
          </div>
        )}
      </div>
      {!!tasks.data?.tasks?.length && (
        <>
          <div className={styles.section}>
            <h2>{t('deskAccount.tasks')}</h2>
            {tasks.data.reputation_eligible && (
              <small>
                {t('deskAccount.weeklyRep')} {tasks.data.week_reputation} / {tasks.data.week_cap}
              </small>
            )}
          </div>
          <div className={styles.grid}>
            {tasks.data.tasks.map((task) => (
              <article key={task.key} className={styles.badge}>
                <div>
                  <small>
                    {t(task.period === 'weekly' ? 'deskAccount.weeklyTask' : 'deskAccount.daily')} · +{task.energy}{' '}
                    {t('deskAccount.energy')}
                  </small>
                  <strong>{task.title}</strong>
                  <span>
                    {task.progress} / {task.target}
                  </span>
                </div>
                {task.done ? (
                  <small>{t('deskAccount.completed')}</small>
                ) : task.compose ? (
                  <button className={styles.pill} onClick={() => useComposer.getState().openNewTopic()}>
                    {task.cta}
                  </button>
                ) : (
                  task.href && <ReferenceLink label={task.cta || task.title} url={task.href} />
                )}
              </article>
            ))}
          </div>
        </>
      )}
      {tasks.isError && <LoadState error={tasks.error} retry={() => void tasks.refetch()} />}
      <div className={styles.section}>
        <h2>{t('deskAccount.badges')}</h2>
        {['all', 'earned', 'locked'].map((k) => (
          <button key={k} className={styles.pill} aria-pressed={k === filter} onClick={() => setFilter(k)}>
            {t('deskAccount.' + k)}
          </button>
        ))}
      </div>
      {pin.error && <p role="alert">{describe(pin.error)}</p>}
      <div className={styles.grid}>
        {shown.map((b) => (
          <article key={b.key} className={styles.badge} data-locked={!b.unlocked}>
            {b.unlocked ? <Award size={30} /> : <LockKeyhole size={26} />}
            <div>
              <button className={styles.textLink} onClick={() => setBadgeKey(b.key)}>
                {b.name}
              </button>
              <small>{b.description || b.how}</small>
              {!b.unlocked && b.target > 0 && (
                <small>
                  {b.current} / {b.target}
                </small>
              )}
            </div>
            {b.unlocked && (
              <IconButton
                label={t(b.pinned ? 'deskAccount.unpin' : 'deskAccount.pin')}
                aria-pressed={b.pinned}
                disabled={pin.isPending || (!b.pinned && badges.data!.showcase.length >= badges.data!.max_showcase)}
                onClick={() => pin.mutate(b)}
              >
                <Pin fill={b.pinned ? 'currentColor' : 'none'} />
              </IconButton>
            )}
          </article>
        ))}
      </div>
      <Dialog open={!!selected} title={selected?.name || ''} onClose={() => setBadgeKey('')}>
        {selected && (
          <div className={styles.form}>
            <p>{selected.description}</p>
            {selected.how && <p>{selected.how}</p>}
            {selected.reputation > 0 && (
              <p>
                +{selected.reputation} {t('deskAccount.reputation')}
              </p>
            )}
            {selected.target > 0 && (
              <progress aria-label={t('deskAccount.progress')} value={selected.current} max={selected.target} />
            )}
            {selected.unlocked_at && (
              <time dateTime={selected.unlocked_at}>
                {new Date(selected.unlocked_at).toLocaleDateString(i18n.language)}
              </time>
            )}
          </div>
        )}
      </Dialog>
      {!shown.length && <p className={styles.state}>{t('deskAccount.empty')}</p>}
      <div className={styles.section}>
        <h2>{t('deskAccount.reputationLedger')}</h2>
      </div>
      {ledger.isPending || ledger.error ? (
        <LoadState error={ledger.error} retry={() => void ledger.refetch()} />
      ) : (
        <div className={styles.table} data-table="reputation">
          <TableLabels labels={[t('deskAccount.reputationLedger'), t('deskAccount.reason'), t('deskAccount.change')]} />
          {items.length ? (
            items.map((e) => (
              <div key={e.id} className={styles.row}>
                <div>
                  <ReferenceLink label={e.title || e.memo || e.source} url={e.url} />
                  <small>{new Date(e.created_at).toLocaleString(i18n.language)}</small>
                </div>
                <span className={styles.note}>
                  {e.status === 'pending' ? t('deskAccount.pendingReputation') : e.source}
                </span>
                <b data-positive={e.amount > 0 && e.status !== 'pending'} className={styles.num}>
                  {e.amount > 0 ? '+' : ''}
                  {e.amount}
                </b>
              </div>
            ))
          ) : (
            <p className={styles.state}>{t('deskAccount.empty')}</p>
          )}
        </div>
      )}
      <More more={ledger.hasNextPage} busy={ledger.isFetchingNextPage} load={() => void ledger.fetchNextPage()} />
    </div>
  )
}
