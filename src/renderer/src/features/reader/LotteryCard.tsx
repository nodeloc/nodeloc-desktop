import { Check, ChevronRight, CircleAlert, Gift, Info, Minus, Plus, Ticket, X } from 'lucide-react'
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

const COUNTDOWN_UNITS = ['day', 'hour', 'minute', 'second'] as const
const TICKET_PRESETS = [5, 10, 50]

/** Lottery tickets cost one energy point each. */
export function LotteryCard({ lottery }: { lottery: Lottery }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const requireSignIn = useRequireSignIn()
  const drawAt = Date.parse(lottery.draw_at)
  const { username } = useAuthState()
  const user = useCurrentUser()
  const access = useAccountPermissions()
  const self = username?.toLowerCase()
  const mine = !!self && lottery.owner?.toLowerCase() === self
  const won = self && lottery.winners?.find((w) => w.username.toLowerCase() === self)
  const [dialog, setDialog] = useState<'people' | 'winners' | 'edit' | 'close' | null>(null)
  const [now, setNow] = useState(Date.now)
  const until = Math.max(0, drawAt - now)
  const countdown = [
    Math.floor(until / 86_400_000),
    Math.floor(until / 3_600_000) % 24,
    Math.floor(until / 60_000) % 60,
    Math.floor(until / 1_000) % 60
  ]
  const open = lottery.status === 'open' && until > 0
  useEffect(() => {
    if (lottery.status !== 'open') return
    let nextRefresh = Date.now() + 60_000
    const tick = () => {
      const time = Date.now()
      setNow(Math.min(time, drawAt))
      if (time >= drawAt && time >= nextRefresh) {
        nextRefresh = time + 60_000
        void queryClient.invalidateQueries({ queryKey: ['topic', lottery.topic_id] })
      }
    }
    tick()
    const timer = window.setInterval(tick, 1_000)
    return () => window.clearInterval(timer)
  }, [lottery.status, drawAt, lottery.topic_id, queryClient])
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
  const maxParticipants = lottery.max_participants === 1_000_000 ? 0 : lottery.max_participants
  const minParticipants = lottery.min_participants
  const progressGoal = minParticipants > 1 ? minParticipants : maxParticipants
  const participantCount = lottery.participants_count
  const participants = lottery.participants.slice(0, 8)
  const moreParticipants = Math.max(0, participantCount - participants.length)
  const drawn = lottery.status === 'drawn'
  const retired = lottery.status !== 'open' && !drawn
  const finalDate = lottery.drawn_at ?? lottery.draw_at
  const metadata = t(drawn ? 'reader.lottery.drawnAt' : 'reader.lottery.drawAt', {
    time: new Date(drawn ? finalDate : lottery.draw_at).toLocaleString(i18n.language, {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    })
  })
  const resultTitle = won
    ? t('reader.lottery.won', { name: won.level_name, prize: won.prize })
    : drawn && lottery.user_tickets > 0
      ? t('reader.lottery.notWon')
      : t(`reader.lottery.${lottery.status}`)
  const resultIcon = won ? <Check /> : retired ? <CircleAlert /> : <Info />
  const ticketInfo = [
    t('reader.lottery.ticketRange', { min: lottery.min_tickets_per_user, max: lottery.max_tickets_per_user }),
    t('reader.lottery.ticketCost')
  ]
  if (!mine && username) {
    ticketInfo.unshift(t('reader.lottery.myTickets', { count: lottery.user_tickets }))
    if (remaining > 0) ticketInfo.push(t('reader.lottery.ticketsLeft', { count: remaining }))
    if (user?.gamification_score != null)
      ticketInfo.push(t('reader.lottery.balance', { points: user.gamification_score }))
  }
  const countDisabled = busy || remaining === 0 || full || !!insufficientTier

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
    <section className={styles.card} data-status={lottery.status} aria-label={t('reader.lottery.title')}>
      <header className={styles.header}>
        <span className={styles.icon} aria-hidden="true">
          <Gift />
        </span>
        <div className={styles.headline}>
          <h3 className={styles.title}>{lottery.title}</h3>
          {(lottery.status === 'open' || drawn) && (
            <time className={styles.schedule} dateTime={drawn ? finalDate : lottery.draw_at}>
              {metadata}
            </time>
          )}
        </div>
        <span className={styles.status}>{t(`reader.lottery.${lottery.status}`)}</span>
        {open && user?.admin && (
          <Button className={styles.adminClose} size="sm" icon={<X />} onClick={() => setDialog('close')}>
            {t('reader.lottery.closeRefund')}
          </Button>
        )}
      </header>

      {open && (
        <div className={`${styles.panel} ${styles.drawPanel}`}>
          <div className={styles.clock}>
            <span className={styles.muted}>{t('reader.lottery.timeLeft')}</span>
            <div className={styles.clockTiles}>
              {COUNTDOWN_UNITS.map((unit, index) => (
                <span key={unit} className={styles.clockTile}>
                  <strong>{index ? String(countdown[index]).padStart(2, '0') : countdown[index]}</strong>
                  <small>{t(`reader.lottery.clock.${unit}`)}</small>
                </span>
              ))}
            </div>
          </div>
          <div className={styles.goal}>
            <div className={styles.goalLabels}>
              <span>{t('reader.lottery.participants', { count: participantCount })}</span>
              {minParticipants > 1
                ? <span>{t('reader.lottery.minParticipants', { count: minParticipants })}</span>
                : maxParticipants > 0 && <span>{t('reader.lottery.maxParticipants', { count: maxParticipants })}</span>}
            </div>
            {progressGoal > 0 && (
              <progress value={Math.min(participantCount, progressGoal)} max={progressGoal} aria-label={t('reader.lottery.peopleLabel')} />
            )}
            <div className={styles.muted}>
              {[
                t('reader.lottery.tickets', { count: lottery.tickets_count }),
                t('reader.lottery.ticketCost'),
                lottery.min_trust_level > 0 && t('reader.lottery.minTrust', {
                  level: t(`composer.tiers.${lottery.min_trust_level}`)
                }),
                minParticipants > 1 && maxParticipants > 0 && t('reader.lottery.maxParticipants', { count: maxParticipants })
              ].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
      )}
      {open && (
        <div className={`${styles.panel} ${styles.peopleStrip}`}>
          <strong>{t('reader.lottery.peopleLabel')}</strong>
          {participantCount === 0 ? (
            <span className={styles.muted}>{t('reader.lottery.emptyParticipants')}</span>
          ) : (
            <>
              <div className={styles.participants}>
                {participants.map((participant) => (
                  <UserAvatarLink
                    key={participant.username}
                    username={participant.username}
                    title={`${participant.username} · ${t('reader.lottery.tickets', { count: participant.tickets })}`}
                  >
                    <Avatar template={participant.avatar_template} username={participant.username} size={32} />
                  </UserAvatarLink>
                ))}
                {moreParticipants > 0 && <span className={styles.more}>+{moreParticipants}</span>}
              </div>
              <button type="button" className={styles.peopleLink} aria-haspopup="dialog" onClick={() => setDialog('people')}>
                {t('reader.lottery.people')}<ChevronRight size={14} />
              </button>
            </>
          )}
        </div>
      )}

      {!open && (
        <div className={styles.result} data-tone={retired ? 'closed' : won ? 'won' : 'neutral'}>
          {resultIcon}
          <div>
            <strong>{lottery.status === 'open' ? t('reader.lottery.drawing') : resultTitle}</strong>
            {(drawn || retired) && (
              <div>
                {retired
                  ? t('reader.lottery.refunded')
                  : t('reader.lottery.resultTotals', { people: participantCount, tickets: lottery.tickets_count })}
                {won && lottery.owner && (
                  <> · <Link to={'/chat/@' + encodeURIComponent(lottery.owner)}>{t('reader.lottery.redeem')}</Link></>
                )}
                {' · '}
                <button type="button" className={styles.resultAction} aria-haspopup="dialog" onClick={() => setDialog('people')}>
                  {t('reader.lottery.people')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {lottery.levels.length > 0 && (
        <div className={`${styles.panel} ${styles.prizePanel}`}>
          <div className={styles.prizeHeader}>
            <h4>{t('reader.lottery.prizes')}</h4>
            {drawn && (
              <button type="button" className={styles.peopleLink} aria-haspopup="dialog" onClick={() => setDialog('winners')}>
                {t('reader.lottery.winners')}<ChevronRight size={14} />
              </button>
            )}
          </div>
          <ul className={styles.levels}>
            {lottery.levels.map((level, index) => {
              const samePrize = lottery.levels.filter((item) => item.name === level.name && item.prize === level.prize)
              const winners = drawn ? lottery.winners?.filter((winner) => winner.level_id === undefined
                ? samePrize.length === 1 && winner.level_name === level.name && winner.prize === level.prize
                : winner.level_id === level.id) ?? [] : []
              return (
                <li key={level.id}>
                  <span className={styles.levelName} data-rank={index}>{level.name}</span>
                  <span className={styles.prize}>{level.prize}</span>
                  <span className={styles.quantity}>{t('reader.lottery.prizeQuantity', { count: level.quantity })}</span>
                  {winners.length > 0 && (
                    <button type="button" className={styles.winnerChip} aria-haspopup="dialog" onClick={() => setDialog('winners')}>
                      <span className={styles.participants} aria-hidden="true">
                        {winners.slice(0, 3).map((winner) => (
                          <Avatar key={winner.username} template={winner.avatar_template} username={winner.username} size={28} />
                        ))}
                      </span>
                      <span>{winners.length === 1 ? winners[0].username : t('reader.lottery.winnerGroup', {
                        username: winners[0].username, count: winners.length
                      })}</span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {open && (
        <footer className={`${styles.panel} ${styles.buyPanel}`}>
          <span className={styles.muted}>{ticketInfo.join(' · ')}</span>
          <div className={styles.buyControls}>
            {!mine && username && remaining > 0 && (
              <>
                <div className={styles.stepper} role="group" aria-label={t('interactions.lottery.quantity')}>
                  <button type="button" disabled={countDisabled || random || quantityToBuy <= minimum}
                    aria-label={t('reader.lottery.removeTicket')} onClick={() => setQuantity(quantityToBuy - 1)}>
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    aria-label={t('interactions.lottery.quantity')}
                    min={minimum}
                    max={Math.max(remaining, 1)}
                    value={quantityToBuy}
                    disabled={countDisabled || random}
                    onChange={(event) => setQuantity(
                      Math.max(minimum, Math.min(Math.floor(Number(event.target.value)) || 1, Math.max(remaining, 1)))
                    )}
                  />
                  <button type="button" disabled={countDisabled || random || quantityToBuy >= remaining}
                    aria-label={t('reader.lottery.addTicket')} onClick={() => setQuantity(quantityToBuy + 1)}>
                    <Plus size={14} />
                  </button>
                </div>
                <div className={styles.presets}>
                  {TICKET_PRESETS.filter((amount) => amount >= minimum && amount < remaining).map((amount) => (
                    <button key={amount} type="button" aria-pressed={quantityToBuy === amount}
                      disabled={countDisabled || random} onClick={() => setQuantity(amount)}>
                      {t('reader.lottery.tickets', { count: amount })}
                    </button>
                  ))}
                  <button type="button" aria-pressed={quantityToBuy === remaining}
                    disabled={countDisabled || random} onClick={() => setQuantity(remaining)}>
                    {t('reader.lottery.maxTickets', { count: remaining })}
                  </button>
                </div>
              </>
            )}
            <div className={styles.buyActions}>
              {open && canManage && username && (
                <Button size="sm" onClick={() => setDialog('edit')}>{t('reader.lottery.manage')}</Button>
              )}
              {!mine && username && remaining > 0 && (
                <label className={styles.randomField}>
                  <input type="checkbox" checked={random} onChange={(event) => setRandom(event.target.checked)} />
                  {t('interactions.lottery.random')}
                </label>
              )}
              {!mine && (
                <Button
                  variant="primary"
                  size="sm"
                  className={styles.buyButton}
                  icon={<Ticket />}
                  disabled={countDisabled}
                  onClick={() => void participate()}
                >
                  {t(!username ? 'reader.lottery.signInToParticipate' : lottery.is_participating
                    ? 'reader.lottery.addTickets' : 'reader.lottery.participate')}
                </Button>
              )}
            </div>
          </div>
          {!mine && username && remaining > 0 && (
            <span className={styles.muted}>
              {t(random ? 'reader.lottery.randomCost' : 'reader.lottery.cost', {
                points: quantityToBuy, min: minimum, max: remaining
              })}
            </span>
          )}
        </footer>
      )}
      {(dialog === 'people' || dialog === 'winners') && (
        <LotteryPeople lottery={lottery} mode={dialog} close={() => setDialog(null)} />
      )}
      {((dialog === 'edit' && canManage) || (dialog === 'close' && user?.admin)) && username && (
        <LotteryRules lottery={lottery} username={username} mode={dialog} close={() => setDialog(null)} />
      )}
    </section>
  )
}
