import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import type { Lottery } from '../../api/types'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { UserAvatarLink } from '../profile/UserAvatarLink'
import { LoadState } from '../account/AccountPanelParts'
import { useAuthState } from '../account/use-session'
import styles from './LotteryCard.module.css'

interface Person {
  username: string
  avatar_url?: string | null
  tickets: number
  joined_at?: string
  prize?: string
}
export function LotteryPeople({
  lottery,
  mode,
  close
}: {
  lottery: Lottery
  mode: 'people' | 'winners'
  close: () => void
}) {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('byTickets')
  const query = useQuery({
    queryKey: ['lottery-people', lottery.id, username],
    enabled: mode === 'people',
    queryFn: () =>
      apiRequest<{ participants: Person[]; participant_count: number; ticket_count: number }>({
        path: '/api/v1/lotteries/' + lottery.id + '/participants',
        expectedUsername: username
      })
  })
  const people: Person[] | undefined =
    mode === 'people'
      ? query.data?.participants
      : (lottery.winners ?? []).map((w) => ({
          username: w.username,
          avatar_url: w.avatar_template,
          joined_at: w.joined_at,
          tickets: w.tickets ?? 0,
          prize: w.level_name + ' · ' + w.prize
        }))
  const shown = people
    ?.filter((p) => p.username.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 'byTickets' ? b.tickets - a.tickets : Date.parse(a.joined_at ?? '') - Date.parse(b.joined_at ?? '')
    )
  const total = query.data?.ticket_count ?? lottery.tickets_count
  return (
    <Dialog open title={t(mode === 'people' ? 'reader.lottery.allPeople' : 'reader.lottery.winners')} onClose={close}>
      {people ? (
        <section className={styles.peopleForm}>
          {mode === 'people' && (
            <p>
              {t('reader.lottery.participants', { count: query.data!.participant_count })} ·{' '}
              {t('reader.lottery.tickets', { count: total })}
            </p>
          )}
          <input
            type="search"
            aria-label={t('reader.lottery.find')}
            placeholder={t('reader.lottery.find')}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className={styles.join}>
            {['byTickets', 'byTime'].map((s) => (
              <Button key={s} size="sm" aria-pressed={s === sort} onClick={() => setSort(s)}>
                {t('reader.lottery.' + s)}
              </Button>
            ))}
          </div>
          <div className={styles.peopleList}>
            {shown?.map((p, i) => (
              <div key={p.username + '/' + (p.prize ?? i)}>
                <UserAvatarLink username={p.username} onClick={close}>
                  <Avatar size={28} username={p.username} template={p.avatar_url ?? ''} />
                  {p.username}
                </UserAvatarLink>
                <span>
                  {p.prize ??
                    t('reader.lottery.share', { percent: total ? Math.round((p.tickets / total) * 1000) / 10 : 0 })}
                </span>
                <b>{t('reader.lottery.tickets', { count: p.tickets })}</b>
              </div>
            ))}
            {!shown?.length && <p>{t('reader.lottery.noPeople')}</p>}
          </div>
          {query.data && people.length < query.data.participant_count && (
            <small>{t('reader.lottery.limited', { count: people.length })}</small>
          )}
        </section>
      ) : (
        <LoadState error={query.error} retry={() => void query.refetch()} />
      )}
    </Dialog>
  )
}
