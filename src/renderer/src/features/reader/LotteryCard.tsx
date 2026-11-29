import { Gift, Ticket, Trophy } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { apiRequest } from '../../api/client'
import type { Lottery } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { formatRelativeTime } from '../../lib/format'
import { UserAvatarLink } from '../profile/UserAvatarLink'
import {
  CURRENT_USER_KEY,
  useRequireSignIn,
  useCurrentUser,
  useAccountPermissions,
  useAuthState
} from '../account/use-session'
import { LotteryPeople } from './LotteryPeople'
import { LotteryRules } from './LotteryRules'
import styles from './LotteryCard.module.css'

/** Lottery tickets cost one energy point each. */
export function LotteryCard({ lottery }: { lottery: Lottery }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const requireSignIn = useRequireSignIn()
  const drawAt = new Date(lottery.draw_at)
  const { username } = useAuthState()
  const user = useCurrentUser()
  const access = useAccountPermissions()
  const self = username?.toLowerCase()
  const mine = !!self && lottery.owner?.toLowerCase() === self
  const won = self && lottery.winners?.find((w) => w.username.toLowerCase() === self)
  const [dialog, setDialog] = useState<'people' | 'winners' | 'edit' | 'close' | null>(null)
  const [now, setNow] = useState(Date.now)
  const until = Math.max(0, drawAt.getTime() - now)
  const open = lottery.status === 'open' && until > 0
  useEffect(() => {
    if (lottery.status !== 'open') return
    const tick = () => {
      const time = Date.now()
      setNow(time)
      if (time >= new Date(lottery.draw_at).getTime())
        void queryClient.invalidateQueries({ queryKey: ['topic', lottery.topic_id] })
    }
    const timer = window.setInterval(tick, 60_000)
    return () => window.clearInterval(timer)
  }, [lottery.status, lottery.draw_at, lottery.topic_id, queryClient])
  const full =
    !lottery.user_tickets && lottery.max_participants > 0 && lottery.participants_count >= lottery.max_participants
  const canManage = mine || Boolean(access.data?.permissions.includes('nodes.moderate'))
  const insufficientTier = user && user.trust_level < lottery.min_trust_level

  const minimum = Math.max(lottery.min_tickets_per_user - lottery.user_tickets, 1)
  const remaining = Math.max(lottery.max_tickets_per_user - lottery.user_tickets, 0)
  const [quantity, setQuantity] = useState(Math.min(minimum, Math.max(remaining, 1)))
  const quantityToBuy = Math.max(minimum, Math.min(quantity, remaining))
  const [random, setRandom] = useState(false)
  const [busy, setBusy] = useState(false)
  const purchase = useRef<{ selection: string; key: string } | null>(null)

  const participate = async (): Promise<void> => {
    if (!requireSignIn() || busy || !open || mine || full || insufficientTier || remaining === 0) return
    setBusy(true)
    try {
      const selection = JSON.stringify([username, lottery.id, quantityToBuy, random, lottery.user_tickets])
      if (purchase.current?.selection !== selection) purchase.current = { selection, key: crypto.randomUUID() }
      const response = await apiRequest<{ tickets: number }>({
        method: 'POST',
        path: `/api/v1/lotteries/${lottery.id}/tickets`,
        expectedUsername: username,
        json: { tickets: quantityToBuy, random },
        idempotencyKey: purchase.current.key,
        priority: 'user'
      })
      purchase.current = null
      showToast(t('interactions.lottery.joined', { count: response.tickets }), 'success')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['topic', lottery.topic_id] }),
        queryClient.invalidateQueries({ queryKey: ['lottery-people', lottery.id] }),
        queryClient.invalidateQueries({ queryKey: ['desk-account', username] })
      ])
      void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY })
      void queryClient.invalidateQueries({ queryKey: ['points-balance'] })
    } catch (error) {
      showToast(errorMessage(error), 'danger')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.card} data-status={lottery.status}>
      <header className={styles.header}>
        <span className={styles.icon}>
          <Gift />
        </span>
        <div className={styles.headline}>
          <span className={styles.kicker}>{t('reader.lottery.title')}</span>
          <h3 className={styles.title}>{lottery.title}</h3>
        </div>
        <span className={styles.status}>{t(`reader.lottery.${lottery.status}`)}</span>
        {open && user?.admin && (
          <Button size="sm" onClick={() => setDialog('close')}>
            {t('reader.lottery.closeRefund')}
          </Button>
        )}
      </header>

      {lottery.status === 'open' && (
        <strong>
          {until
            ? t('reader.lottery.countdown', {
                days: Math.floor(until / 86400000),
                hours: Math.floor(until / 3600000) % 24,
                minutes: Math.floor(until / 60000) % 60
              })
            : t('reader.lottery.drawing')}
        </strong>
      )}
      <ul className={styles.levels} aria-label={t('reader.lottery.prizes')}>
        {lottery.levels.map((level) => (
          <li key={level.id}>
            <span className={styles.levelName}>{level.name}</span>
            <span className={styles.prize}>{level.prize}</span>
            <span className={styles.quantity}>×{level.quantity}</span>
          </li>
        ))}
      </ul>

      <dl className={styles.stats}>
        <div>
          <dt>{t('reader.lottery.participants', { count: lottery.participants_count })}</dt>
          <dd>{t('reader.lottery.minParticipants', { count: lottery.min_participants })}</dd>
        </div>
        <div>
          <dt>{t('reader.lottery.tickets', { count: lottery.tickets_count })}</dt>
          <dd>{t('reader.lottery.myTickets', { count: lottery.user_tickets })}</dd>
        </div>
        <div>
          <dt title={drawAt.toLocaleString(i18n.language)}>
            {t('reader.lottery.drawAt', { time: formatRelativeTime(lottery.draw_at, i18n.language) })}
          </dt>
          <dd>
            {lottery.min_trust_level > 0 ? t('reader.lottery.minTrust', { level: lottery.min_trust_level }) : null}
            {lottery.max_participants > 0 ? ` · ≤ ${lottery.max_participants}` : ''}
          </dd>
        </div>
      </dl>

      {lottery.status === 'drawn' && (
        <div className={styles.winners}>
          <Button icon={<Trophy />} onClick={() => setDialog('winners')}>
            {t('reader.lottery.winners')}
          </Button>
          {won && lottery.owner && (
            <p>
              <strong>{t('reader.lottery.won', { name: won.level_name, prize: won.prize })}</strong>
              {' · '}
              <Link to={'/chat/@' + encodeURIComponent(lottery.owner)}>{t('reader.lottery.redeem')}</Link>
            </p>
          )}
          {lottery.winners?.length ? (
            <ul>
              {lottery.winners.slice(0, 6).map((winner) => (
                <li key={`${winner.username}-${winner.level_name}`}>
                  <UserAvatarLink username={winner.username} className={styles.person}>
                    <Avatar template={winner.avatar_template} username={winner.username} size={20} />
                    {winner.username}
                  </UserAvatarLink>
                  <span className={styles.prize}>
                    {winner.level_name} · {winner.prize}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t('reader.lottery.noWinners')}</p>
          )}
        </div>
      )}

      {lottery.participants.length > 0 && (
        <div className={styles.participants}>
          {lottery.participants.slice(0, 16).map((participant) => (
            <UserAvatarLink
              key={participant.username}
              username={participant.username}
              title={`${participant.username} · ${participant.tickets}`}
            >
              <Avatar template={participant.avatar_template} username={participant.username} size={24} />
            </UserAvatarLink>
          ))}
          {lottery.participants_count > 16 && <span className={styles.muted}>+{lottery.participants_count - 16}</span>}
        </div>
      )}

      <div className={styles.join}>
        <Button size="sm" onClick={() => setDialog('people')}>
          {t('reader.lottery.people')}
        </Button>
        {lottery.is_participating && <b>{t('reader.lottery.mine')}</b>}
        {open && canManage && username && (
          <Button size="sm" onClick={() => setDialog('edit')}>
            {t('reader.lottery.manage')}
          </Button>
        )}
      </div>
      {(dialog === 'people' || dialog === 'winners') && (
        <LotteryPeople lottery={lottery} mode={dialog} close={() => setDialog(null)} />
      )}
      {((dialog === 'edit' && canManage) || (dialog === 'close' && user?.admin)) && username && (
        <LotteryRules lottery={lottery} username={username} mode={dialog} close={() => setDialog(null)} />
      )}
      {open && !mine && (
        <footer className={styles.footer}>
          <span className={styles.muted}>
            {t('reader.lottery.ticketCost')}
            {remaining > 0 &&
              ' · ' +
                t(random ? 'reader.lottery.randomCost' : 'reader.lottery.cost', {
                  points: quantityToBuy,
                  min: minimum,
                  max: remaining
                })}
            {user?.gamification_score != null &&
              ' · ' + t('reader.lottery.balance', { points: user.gamification_score })}
          </span>
          <div className={styles.join}>
            <label className={styles.quantityField}>
              <span>{t('interactions.lottery.quantity')}</span>
              <input
                type="number"
                min={minimum}
                max={Math.max(remaining, 1)}
                value={quantityToBuy}
                disabled={random || remaining === 0}
                onChange={(event) =>
                  setQuantity(
                    Math.max(minimum, Math.min(Math.floor(Number(event.target.value)) || 1, Math.max(remaining, 1)))
                  )
                }
              />
            </label>
            <label className={styles.randomField}>
              <input type="checkbox" checked={random} onChange={(event) => setRandom(event.target.checked)} />
              {t('interactions.lottery.random')}
            </label>
            <Button
              variant="primary"
              size="sm"
              icon={<Ticket />}
              disabled={busy || remaining === 0 || full || !!insufficientTier}
              onClick={() => void participate()}
            >
              {t(
                !username
                  ? 'reader.lottery.signInToParticipate'
                  : lottery.is_participating
                    ? 'reader.lottery.addTickets'
                    : 'reader.lottery.participate'
              )}
            </Button>
          </div>
        </footer>
      )}
    </section>
  )
}
