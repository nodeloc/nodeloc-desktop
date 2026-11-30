import { useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  CircleEllipsis,
  Gift,
  Heart,
  ShoppingBag,
  Star,
  Zap
} from 'lucide-react'
import { apiRequest } from '../../api/client'
import { LoadState, More, ReferenceLink } from './AccountPanelParts'
import { CheckInButton } from './CheckInButton'
import { EnergyActions, type TransferTerms } from './EnergyActions'
import { useCurrentUser } from './use-session'
import messages from './energy-messages'
import styles from './EnergyPage.module.css'

interface EarnWay {
  kind: string
  label: string
  amount: number | null
  min?: number
  max?: number
  reply_amount?: number
}
interface AccountPoints {
  balance: number
  transfer?: TransferTerms
  earn_ways?: EarnWay[]
}
interface Summary {
  month: string
  income: number
  expense: number
  week_income: number
  active_months: string[]
  kinds?: { kind: string; income: number; expense: number }[]
}
interface Entry {
  id: number
  no?: string
  amount: number
  balance_after?: number
  counterpart?: string
  streak?: number
  memo?: string | null
  kind: string
  ref?: { label: string; type?: string; url?: string }
  created_at: string
}
interface Ledger {
  entries: Entry[]
  next_before?: number
  total?: number
}

const zone = 'Asia/Shanghai'
const dayKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
const groups = ['checkin', 'tip', 'games', 'reward', 'spend', 'other'] as const
const games = new Set([
  'red_envelope_fund',
  'red_envelope_claim',
  'red_envelope_refund',
  'lottery_ticket',
  'lottery_payout',
  'lottery_refund'
])
const rewards = new Set([
  'featured_reward',
  'featured_reward_revoke',
  'node_owner_reward',
  'node_owner_reward_revoke',
  'moderator_stipend',
  'system_reward',
  'app_award',
  'app_award_revert',
  'task_reward',
  'onboarding_reward'
])
const invites = new Set([
  'invite_reward',
  'invite_welcome',
  'invite_level_reward',
  'invite_second_reward',
  'invite_milestone'
])
const spends = new Set(['content_unlock', 'pay', 'pay_refund', 'pay_transfer', 'app_spend'])
const icons = {
  checkin: CalendarCheck,
  tipIn: Heart,
  tipOut: Heart,
  games: Gift,
  reward: Star,
  invite: Star,
  sendIn: ArrowLeft,
  sendOut: ArrowRight,
  spend: ShoppingBag,
  other: CircleEllipsis
}
type EntryType = keyof typeof icons

function entryType(kind: string, incoming: boolean): EntryType {
  if (kind === 'checkin') return 'checkin'
  if (kind === 'tip' || kind === 'tip_revoke') return incoming ? 'tipIn' : 'tipOut'
  if (kind === 'transfer') return incoming ? 'sendIn' : 'sendOut'
  if (games.has(kind)) return 'games'
  if (rewards.has(kind)) return 'reward'
  if (invites.has(kind)) return 'invite'
  if (spends.has(kind)) return 'spend'
  return 'other'
}

function typeKey(type: EntryType) {
  return (
    'energyPage.' + (['reward', 'other', 'checkin', 'games'].includes(type) ? 'groups.' : 'types.') + type
  )
}

function titleKey(entry: Entry, type: EntryType): string | undefined {
  if (entry.kind === 'tip_revoke')
    return 'energyPage.entries.' + (entry.amount > 0 ? 'tipReturned' : 'tipRevoked')
  if (entry.kind === 'tip' || entry.kind === 'transfer')
    return entry.counterpart ? 'energyPage.entries.' + type : typeKey(type)
  if (entry.kind === 'content_unlock')
    return 'energyPage.entries.' + (entry.amount > 0 ? 'unlockIn' : 'unlockOut')
  if (Object.hasOwn(messages.en.entries, entry.kind)) return 'energyPage.entries.' + entry.kind
}

function groupByDay(entries: Entry[]) {
  const days = new Map<string, { rows: Entry[]; income: number; expense: number }>()
  for (const entry of entries) {
    const key = dayKey.format(new Date(entry.created_at))
    const day = days.get(key) ?? { rows: [], income: 0, expense: 0 }
    day.rows.push(entry)
    if (entry.amount > 0) day.income += entry.amount
    else day.expense -= entry.amount
    days.set(key, day)
  }
  return [...days]
}

function earnAmount(way: EarnWay, number: (n: number) => string, t: (key: string) => string) {
  if (way.amount != null) {
    return '+' + number(way.amount) + (way.reply_amount != null ? ' / +' + number(way.reply_amount) : '')
  }
  if (way.min != null && way.max != null) return '+' + number(way.min) + '–' + number(way.max)
  if (way.kind === 'luck' || way.kind === 'tips')
    return t(way.kind === 'luck' ? 'energyPage.luck' : 'energyPage.variable')
  return ''
}

function EnergyRow({ entry, open, toggle }: { entry: Entry; open: boolean; toggle: () => void }) {
  const { t, i18n } = useTranslation()
  const format = (n: number) => n.toLocaleString(i18n.language)
  const time = new Date(entry.created_at)
  const type = entryType(entry.kind, entry.amount > 0)
  const Icon = icons[type]
  const title = titleKey(entry, type)
  const noteKind = ['tip', 'transfer', 'admin_adjust'].includes(entry.kind)
  const sub =
    entry.kind === 'checkin'
      ? entry.streak
        ? t('energyPage.streak', { n: entry.streak })
        : ''
      : entry.ref && entry.ref.type !== 'user'
        ? entry.ref.label
        : (noteKind && entry.memo) || entry.ref?.label || entry.memo
  return (
    <div className={styles.entry} data-entry={entry.id}>
      <button type="button" className={styles.row} aria-expanded={open} onClick={toggle}>
        <span className={styles.icon} data-type={type}>
          <Icon size={20} />
        </span>
        <span className={styles.entryText}>
          <strong>
            {title
              ? t(title, { who: 'u/' + entry.counterpart })
              : entry.memo || entry.ref?.label || entry.kind}
          </strong>
          <small>
            <time dateTime={entry.created_at}>
              {time.toLocaleTimeString(i18n.language, {
                timeZone: zone,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
              })}
            </time>
            {sub && ' · ' + sub}
          </small>
        </span>
        <span className={styles.entryAmount}>
          <strong data-positive={entry.amount > 0}>
            {entry.amount > 0 ? '+' : '−'}
            {format(Math.abs(entry.amount))}
          </strong>
          {entry.balance_after != null && (
            <small>
              {t('deskAccount.balance')} {format(entry.balance_after)}
            </small>
          )}
        </span>
        <ChevronDown size={16} className={styles.chevron} />
      </button>
      {open && (
        <dl className={styles.detail}>
          {entry.no && (
            <>
              <dt>{t('energyPage.serial')}</dt>
              <dd>{entry.no}</dd>
            </>
          )}
          <dt>{t('energyPage.time')}</dt>
          <dd>{time.toLocaleString(i18n.language, { timeZone: zone })}</dd>
          <dt>{t('energyPage.type')}</dt>
          <dd>{t(typeKey(type))}</dd>
          {(entry.ref || entry.counterpart) && (
            <>
              <dt>{t('energyPage.relation')}</dt>
              <dd>
                {entry.ref ? (
                  <ReferenceLink label={entry.ref.label} url={entry.ref.url} />
                ) : (
                  <Link to={'/u/' + encodeURIComponent(entry.counterpart!)}>{'u/' + entry.counterpart}</Link>
                )}
              </dd>
            </>
          )}
          {entry.memo && (noteKind || (!entry.ref && !entry.counterpart)) && (
            <>
              <dt>{t(noteKind ? 'energyPage.note' : 'deskAccount.description')}</dt>
              <dd>{entry.memo}</dd>
            </>
          )}
        </dl>
      )}
    </div>
  )
}

function Breakdown({ summary, spending, period }: { summary: Summary; spending: boolean; period: string }) {
  const { t, i18n } = useTranslation()
  const totals = new Map<EntryType, number>()
  for (const item of summary.kinds ?? []) {
    let category = entryType(item.kind, !spending)
    if (category === 'invite') category = 'reward'
    if (spending ? ['checkin', 'reward'].includes(category) : category === 'spend') category = 'other'
    const amount = spending ? item.expense : item.income
    if (amount > 0) totals.set(category, (totals.get(category) ?? 0) + amount)
  }
  const rows = [...totals].sort((a, b) => b[1] - a[1])
  const total = spending ? summary.expense : summary.income
  return (
    <section className={styles.sideCard}>
      <h2>
        {t(spending ? 'energyPage.mixOut' : 'energyPage.mixIn')} · {period}
      </h2>
      <p>
        {total
          ? t('energyPage.total', { amount: (spending ? '−' : '+') + total.toLocaleString(i18n.language) })
          : t(spending ? 'energyPage.noSpend' : 'energyPage.noIncome')}
      </p>
      {rows.map(([type, value]) => (
        <div className={styles.mixRow} key={type}>
          <div>
            <span>{t(typeKey(type))}</span>
            <b>{value.toLocaleString(i18n.language)}</b>
          </div>
          <span className={styles.bar}>
            <span data-type={type} style={{ width: (value / rows[0][1]) * 100 + '%' }} />
          </span>
        </div>
      ))}
    </section>
  )
}

export function EnergyPage({ username }: { username: string }) {
  const { t, i18n } = useTranslation()
  const user = useCurrentUser()
  const [month, setMonth] = useState('')
  const [direction, setDirection] = useState('')
  const [group, setGroup] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const points = useQuery({
    queryKey: ['desk-account', username, 'points'],
    queryFn: () => apiRequest<AccountPoints>({ path: '/api/v1/points', expectedUsername: username })
  })
  const summaryOptions = (period: string) => ({
    queryKey: ['desk-account', username, 'points-summary', period],
    queryFn: () =>
      apiRequest<Summary>({
        path: '/api/v1/points/summary',
        expectedUsername: username,
        query: { month: period || undefined }
      })
  })
  const current = useQuery(summaryOptions(''))
  const summary = useQuery(summaryOptions(month))
  const rank = useQuery({
    queryKey: ['desk-account', username, 'points-rank'],
    queryFn: () =>
      apiRequest<{ me?: { rank: number } }>({
        path: '/api/v1/points/leaderboard',
        query: { period: 'all', limit: 1 },
        expectedUsername: username
      })
  })
  const ledger = useInfiniteQuery({
    queryKey: ['desk-account', username, 'points-ledger', month, direction, group],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<Ledger>({
        path: '/api/v1/points/history',
        expectedUsername: username,
        query: {
          month: month || undefined,
          direction: direction || undefined,
          group: group || undefined,
          before: pageParam || undefined,
          limit: 20
        }
      }),
    getNextPageParam: (page) => page.next_before || undefined
  })
  if (!points.data) return <LoadState error={points.error} retry={() => void points.refetch()} />
  const entries = ledger.data?.pages.flatMap((page) => page.entries) ?? []
  const totalRows = ledger.data?.pages[0].total
  const ways = points.data.earn_ways ?? []
  const invite = ways.find((way) => way.kind === 'invite')?.amount ?? 0
  const format = (n: number) => n.toLocaleString(i18n.language)
  const monthName = (ym: string) =>
    new Date(ym + '-01T04:00:00Z').toLocaleDateString(i18n.language, {
      timeZone: zone,
      year: 'numeric',
      month: 'long'
    })
  const today = dayKey.format(Date.now())
  const yesterday = dayKey.format(Date.now() - 86_400_000)
  const setFilter = (set: (s: string) => void, value: string) => {
    set(value)
    setOpen(null)
  }
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>{t('energyPage.title')}</h1>
      <div className={styles.split}>
        <div className={styles.main}>
          <section className={styles.hero} aria-label={t('deskAccount.balance')}>
            <div className={styles.top}>
              <div>
                <span className={styles.heroLabel}>
                  <Zap size={16} />
                  {t('energyPage.balance')}
                </span>
                <strong className={styles.balance}>{format(points.data.balance)}</strong>
              </div>
              <div className={styles.actions}>
                {user?.id != null && <CheckInButton userId={user.id} username={username} variant="energy" />}
                <EnergyActions
                  username={username}
                  balance={points.data.balance}
                  terms={points.data.transfer}
                />
              </div>
            </div>
            <div className={styles.stats}>
              <div title={current.data && t('energyPage.week') + ' +' + format(current.data.week_income)}>
                <span>{t('energyPage.monthIn')}</span>
                <b className={styles.positive}>{current.data ? '+' + format(current.data.income) : '—'}</b>
              </div>
              <div>
                <span>{t('energyPage.monthOut')}</span>
                <b>{current.data ? '−' + format(current.data.expense) : '—'}</b>
              </div>
              <Link to="/rank">
                <span>{t('energyPage.rank')}</span>
                <b>
                  {rank.data?.me
                    ? rank.data.me.rank
                      ? t('energyPage.ranked', { rank: format(rank.data.me.rank) })
                      : t('energyPage.unranked')
                    : '—'}
                </b>
              </Link>
            </div>
          </section>
          <div className={styles.filters}>
            <div className={styles.segment} role="group" aria-label={t('energyPage.direction')}>
              {[
                ['', 'all'],
                ['in', 'income'],
                ['out', 'expense']
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={direction === value}
                  onClick={() => setFilter(setDirection, value)}
                >
                  {t('deskAccount.' + label)}
                </button>
              ))}
            </div>
            <select
              aria-label={t('deskAccount.month')}
              value={month}
              onChange={(e) => setFilter(setMonth, e.target.value)}
            >
              <option value="">{t('deskAccount.allTime')}</option>
              {current.data?.active_months.map((value) => (
                <option key={value} value={value}>
                  {monthName(value)}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.chips} role="group" aria-label={t('energyPage.type')}>
            {['', ...groups].map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={group === value}
                onClick={() => setFilter(setGroup, value)}
              >
                {t(value ? 'energyPage.groups.' + value : 'deskAccount.all')}
              </button>
            ))}
          </div>
          <div className={styles.ledger} aria-label={t('deskAccount.ledger')}>
            {!ledger.data ? (
              <LoadState error={ledger.error} retry={() => void ledger.refetch()} />
            ) : entries.length ? (
              <>
                {groupByDay(entries).map(([date, day]) => {
                  const stamp = new Date(day.rows[0].created_at)
                  const label = stamp.toLocaleDateString(i18n.language, {
                    timeZone: zone,
                    month: 'short',
                    day: 'numeric',
                    ...(today.slice(0, 4) !== date.slice(0, 4) ? { year: 'numeric' as const } : {})
                  })
                  const relative =
                    date === today
                      ? t('energyPage.today')
                      : date === yesterday
                        ? t('energyPage.yesterday')
                        : ''
                  return (
                    <section key={date}>
                      <div className={styles.day}>
                        <h2>
                          {relative || label}
                          <small>
                            {relative
                              ? label
                              : stamp.toLocaleDateString(i18n.language, { timeZone: zone, weekday: 'short' })}
                          </small>
                        </h2>
                        <span>
                          {[
                            day.income ? t('deskAccount.income') + ' +' + format(day.income) : '',
                            day.expense ? t('deskAccount.expense') + ' −' + format(day.expense) : ''
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      {day.rows.map((entry) => (
                        <EnergyRow
                          key={entry.id}
                          entry={entry}
                          open={open === entry.id}
                          toggle={() => setOpen(open === entry.id ? null : entry.id)}
                        />
                      ))}
                    </section>
                  )
                })}
                {ledger.error && (
                  <LoadState
                    error={ledger.error}
                    retry={() =>
                      void (ledger.isFetchNextPageError ? ledger.fetchNextPage() : ledger.refetch())
                    }
                  />
                )}
                <More
                  more={ledger.hasNextPage}
                  busy={ledger.isFetchingNextPage}
                  load={() => void ledger.fetchNextPage()}
                />
                <p className={styles.end}>
                  {ledger.hasNextPage
                    ? totalRows != null && t('energyPage.shown', { n: entries.length, total: totalRows })
                    : t('energyPage.end')}
                </p>
              </>
            ) : (
              <div className={styles.empty}>
                <Zap size={24} />
                <strong>{t(direction || month || group ? 'energyPage.noMatch' : 'energyPage.noData')}</strong>
                {direction || month || group ? (
                  <button
                    onClick={() => {
                      setDirection('')
                      setMonth('')
                      setGroup('')
                      setOpen(null)
                    }}
                  >
                    {t('energyPage.reset')}
                  </button>
                ) : (
                  <small>{t('energyPage.emptyHelp')}</small>
                )}
              </div>
            )}
          </div>
        </div>
        <aside className={styles.aside}>
          {summary.data ? (
            <Breakdown
              summary={summary.data}
              spending={direction === 'out'}
              period={month ? monthName(month) : t('energyPage.thisMonth')}
            />
          ) : (
            <LoadState error={summary.error} retry={() => void summary.refetch()} />
          )}
          {ways.length > 0 && (
            <section className={styles.sideCard}>
              <h2>{t('energyPage.earn')}</h2>
              {ways.map((way) => (
                <div key={way.kind} className={styles.way}>
                  <span>{way.label}</span>
                  <b>{earnAmount(way, format, t)}</b>
                </div>
              ))}
              {invite > 0 && (
                <Link className={styles.invite} to="/invites">
                  {t('energyPage.invite', { amount: format(invite) })}
                  <ArrowRight size={16} />
                </Link>
              )}
              <p>{t('energyPage.uses')}</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
