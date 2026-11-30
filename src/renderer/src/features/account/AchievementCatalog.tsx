import { useState } from 'react'
import { ArrowBigUp, Award, Book, Flag, Flame, Heart, MessageSquare, Network, Pencil, Pin, Star, UserRound, Zap, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import type { Badge, Overview } from './use-achievements'
import styles from './AchievementCatalog.module.css'

const badgeIcons: Record<string, LucideIcon> = {
  pen: Pencil, chat: MessageSquare, up: ArrowBigUp, flame: Flame, node: Network,
  star: Star, heart: Heart, flag: Flag, book: Book, bolt: Zap, user: UserRound
}
const categoryLabels = [
  ['发帖', 'posting'], ['互动', 'interaction'], ['节点', 'nodes'], ['坚持', 'persistence'], ['稀有', 'rare']
] as const

interface CatalogProps {
  overview: Overview
  onSelect: (key: string) => void
}
interface PinProps {
  onPin: (badge: Badge) => void
  pinBusy: boolean
}

function retired(badge: Badge) {
  return badge.off || badge.closed || badge.manual
}
function progress(badge: Badge) {
  if (badge.unlocked) return 1
  if (retired(badge) || badge.repeatable || !(badge.target > 0)) return 0
  return Math.min(1, Math.max(0, (badge.current || 0) / badge.target))
}
function earnedDate(badge: Badge, language: string) {
  const value = (badge.repeatable && badge.last_at) || badge.unlocked_at
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(language, { year: 'numeric', month: 'short' }) : ''
}
function Medal({ badge, showTimes }: { badge: Badge; showTimes?: boolean }) {
  const Icon = badgeIcons[badge.icon || ''] || Award
  return <span className={styles.medal} data-tier={badge.tier || 1} data-locked={!badge.unlocked} aria-hidden="true">
    <Icon />
    {showTimes && badge.repeatable && !!badge.times && <span className={styles.times}>×{badge.times}</span>}
  </span>
}
function ProgressBar({ badge }: { badge: Badge }) {
  const { t } = useTranslation()
  return <progress className={styles.bar} max={1} value={progress(badge)} aria-label={t('achievementCatalog.progress')} />
}

function EarnedCard({ badge, onSelect, onPin, atCapacity, pinBusy }: PinProps & {
  badge: Badge; onSelect: CatalogProps['onSelect']; atCapacity: boolean
}) {
  const { t, i18n } = useTranslation()
  const date = earnedDate(badge, i18n.language)
  const pinLabel = t(badge.pinned ? 'deskAccount.unpin' : 'deskAccount.pin')
  return <article className={styles.tile}>
    <button type="button" className={styles.earned} onClick={() => onSelect(badge.key)} aria-label={badge.name}>
      <Medal badge={badge} showTimes />
      <strong>{badge.name}</strong>
      {date && <small>{badge.repeatable ? t('achievementCatalog.latest', { date }) : date}</small>}
    </button>
    <button type="button" className={styles.pin} aria-label={pinLabel} aria-pressed={badge.pinned}
      title={atCapacity && !badge.pinned ? t('achievementCatalog.full') : pinLabel}
      disabled={pinBusy || (atCapacity && !badge.pinned)} onClick={() => onPin(badge)}>
      <Pin size={13} fill={badge.pinned ? 'currentColor' : 'none'} />
    </button>
  </article>
}
function LockedRow({ badge, onSelect }: { badge: Badge; onSelect: CatalogProps['onSelect'] }) {
  const { t } = useTranslation()
  return <button type="button" className={styles.lockedRow} data-retired={!!retired(badge)} onClick={() => onSelect(badge.key)} aria-label={badge.name}>
    <Medal badge={badge} />
    <span className={styles.rowMain}>
      <span className={styles.rowTitle}><b>{badge.name}</b><small>{badge.tier_name}</small>{badge.repeatable && <em>{t('achievementCatalog.repeat')}</em>}</span>
      <span className={styles.how}>{badge.how || badge.description}</span>
      {retired(badge) ? <small>{t(badge.closed ? 'achievementCatalog.ended' : 'achievementCatalog.manual')}</small> :
        (badge.target > 0 || badge.repeatable) && <span className={styles.progressLine}>
          <ProgressBar badge={badge} />{badge.repeatable ? '0 / 1' : (badge.current || 0) + ' / ' + badge.target}
        </span>}
    </span>
    {typeof badge.reputation === 'number' && <span className={styles.reward}>
      <b>{badge.repeatable ? t('achievementCatalog.perAward', { number: badge.reputation }) : '+' + badge.reputation}</b>
      <small>{t('deskAccount.reputation')}</small>
    </span>}
  </button>
}

export function AchievementCatalog({ overview, onSelect, onPin, pinBusy }: CatalogProps & PinProps) {
  const { t } = useTranslation()
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState<'earned' | 'locked' | null>(null)
  const labels = new Map<string, string>(categoryLabels.map(([key, label]) => [key, t('achievementCatalog.' + label)]))
  for (const badge of overview.achievements) {
    const key = badge.category_key || badge.category
    if (key && !badge.legacy) labels.set(key, badge.category || labels.get(key) || key)
  }
  const legacy = overview.achievements.filter(b => b.legacy)
  const choices = [['all', t('deskAccount.all')], ...labels, ['repeat', t('achievementCatalog.repeat')]]
  if (legacy.length) choices.push(['legacy', t('achievementCatalog.legacy')])
  const matched = overview.achievements.filter(b => !b.legacy &&
    (category === 'all' || (category === 'repeat' ? b.repeatable : (b.category_key || b.category) === category)))
  const earned = status === 'locked' ? [] : matched.filter(b => b.unlocked)
  const locked = status === 'earned' ? [] : matched.filter(b => !b.unlocked)
    .sort((a, b) => Number(!!retired(a)) - Number(!!retired(b)) || progress(b) - progress(a))
  const showLegacy = !!legacy.length && status !== 'locked' && (category === 'all' || category === 'legacy')
  const atCapacity = overview.showcase.length >= overview.max_showcase
  const card = (badge: Badge) => <EarnedCard key={badge.key} badge={badge} onSelect={onSelect} onPin={onPin} pinBusy={pinBusy} atCapacity={atCapacity} />
  return <section className={styles.catalog} aria-label={t('deskAccount.badges')}>
    <div className={styles.sectionHead}>
      <h2>{t('deskAccount.badges')}</h2><span>{t('deskAccount.unlocked')} {overview.unlocked_count} / {overview.total}</span>
      <div className={styles.status} role="group" aria-label={t('achievementCatalog.status')}>
        {(['earned', 'locked'] as const).map(value => <button key={value} type="button" aria-pressed={status === value}
          onClick={() => setStatus(status === value ? null : value)}>{t('deskAccount.' + value)}</button>)}
      </div>
    </div>
    <div className={styles.categories} role="group" aria-label={t('achievementCatalog.categories')}>
      {choices.map(([key, label]) => <button type="button" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>{label}</button>)}
    </div>
    {!!earned.length && <div className={styles.group}>
      <h3>{t('deskAccount.unlocked')} · {earned.length}</h3><div className={styles.grid}>{earned.map(card)}</div>
    </div>}
    {!!locked.length && <div className={styles.group}>
      <h3>{t('deskAccount.locked')} · {locked.length} · {t('achievementCatalog.nearest')}</h3>
      <div className={styles.rows}>{locked.map(badge => <LockedRow key={badge.key} badge={badge} onSelect={onSelect} />)}</div>
    </div>}
    {showLegacy && <details key={category} className={styles.legacy} open={category === 'legacy'}>
      <summary>{t('achievementCatalog.legacy')} · {legacy.length}</summary><p>{t('achievementCatalog.legacyHint')}</p>
      <div className={styles.grid}>{legacy.map(card)}</div>
    </details>}
    {!earned.length && !locked.length && !showLegacy && <p className={styles.empty}>{t('achievementCatalog.empty')}</p>}
  </section>
}

export function AchievementShowcase({ overview, onSelect }: CatalogProps) {
  const { t } = useTranslation()
  const shown = overview.showcase.map(key => overview.achievements.find(b => b.key === key)).filter(b => !!b)
  return <section className={styles.showcase} aria-label={t('achievementCatalog.showcase')}>
    <div className={styles.showcaseHead}><h2>{t('achievementCatalog.showcase')}</h2><span>{shown.length} / {overview.max_showcase}</span></div>
    {shown.length ? <div className={styles.showcaseGrid}>{shown.map(badge => <button type="button" key={badge.key} onClick={() => onSelect(badge.key)}>
      <Medal badge={badge} /><span>{badge.name}</span>
    </button>)}</div> : <p className={styles.empty}>{t('achievementCatalog.noShowcase')}</p>}
    <p className={styles.tip}>{t('achievementCatalog.showcaseHint')}</p>
  </section>
}

export function AchievementDetail({ overview, selectedKey, onClose, onPin, pinBusy, pinError }: PinProps & {
  overview: Overview; selectedKey: string; onClose: () => void; pinError?: string
}) {
  const { t, i18n } = useTranslation()
  const badge = overview.achievements.find(b => b.key === selectedKey)
  if (!badge) return null
  const atCapacity = !badge.pinned && overview.showcase.length >= overview.max_showcase
  const date = earnedDate(badge, i18n.language)
  const details = [badge.tier_name, badge.category, badge.repeatable && t('achievementCatalog.repeat')].filter(Boolean)
  let state = t('achievementCatalog.ongoing')
  if (badge.unlocked) {
    state = badge.repeatable ? t('achievementCatalog.received', { number: badge.times || 1 }) :
      date ? t('achievementCatalog.unlockedOn', { date }) : t('deskAccount.unlocked')
  } else if (retired(badge)) state = t(badge.closed ? 'achievementCatalog.ended' : 'achievementCatalog.manual')
  return <Dialog open title={badge.name} onClose={onClose} width={420} bare>
    <div className={styles.detail}>
      <Medal badge={badge} />
      <h2>{badge.name}</h2><div className={styles.meta}>{details.join(' · ')}</div>
      {badge.description && badge.description !== badge.how && <p>{badge.description}</p>}
      {badge.how && <p>{badge.how}</p>}
      <div className={styles.detailState}>
        <div><strong>{state}</strong>{!retired(badge) && !badge.repeatable && badge.target > 0 && <span>{badge.current || 0} / {badge.target}</span>}</div>
        {!retired(badge) && <ProgressBar badge={badge} />}
        {typeof badge.reputation === 'number' && <b>{badge.repeatable ? t('achievementCatalog.perAward', { number: badge.reputation }) : '+' + badge.reputation} {t('deskAccount.reputation')}</b>}
      </div>
      {badge.unlocked && atCapacity && <p className={styles.tip}>{t('achievementCatalog.full')}</p>}
      {pinError && <p role="alert">{pinError}</p>}
      <div className={styles.actions}>
        <Button onClick={onClose}>{t('common.close')}</Button>
        {badge.unlocked && <Button variant={badge.pinned ? 'outline' : 'primary'} disabled={pinBusy || atCapacity} onClick={() => onPin(badge)}>
          {t(badge.pinned ? 'deskAccount.unpin' : 'deskAccount.pin')}
        </Button>}
      </div>
    </div>
  </Dialog>
}
