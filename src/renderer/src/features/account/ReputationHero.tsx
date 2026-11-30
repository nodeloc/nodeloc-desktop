import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ArrowUpRight } from 'lucide-react'
import tierIcons from '../../assets/tier-icons.json'
import type { Reputation, TierStep } from './use-achievements'
import styles from './ReputationHero.module.css'

function tierName(step: TierStep | undefined, language: string) {
  return language.startsWith('en') ? step?.english || step?.name : step?.name
}

function currentLine(rep: Reputation, waitDays: number | undefined, language: string, t: TFunction) {
  if (rep.tier === 8) return t('reputationHero.top')
  if (rep.upgrade_locked_until && Date.parse(rep.upgrade_locked_until) > Date.now()) {
    return t('reputationHero.paused', { date: new Date(rep.upgrade_locked_until).toLocaleDateString(language) })
  }
  if (rep.legend_review === 'pending' && rep.next?.level === 8) return t('reputationHero.legendReview')
  if (rep.tier_review === 'pending' && rep.needed === 0) return t('reputationHero.review')
  const gap = rep.needed?.toLocaleString(language)
  if (rep.tier === 0 && waitDays !== undefined) {
    if (rep.onboarding_done_at) return t('reputationHero.onboardingDone', { days: waitDays })
    if (gap !== undefined) return t('reputationHero.silver', { days: waitDays, gap })
  }
  if (rep.next && gap !== undefined) return t('reputationHero.next', { name: tierName(rep.next, language), gap })
  return rep.needed > 0 ? t('deskAccount.nextNeeded', { count: rep.needed }) : ''
}

function previewLine(step: TierStep, rep: Reputation, waitDays: number | undefined, language: string, t: TFunction) {
  if (step.level === 0) return t('reputationHero.joined')
  if (!Number.isFinite(step.threshold)) return ''
  const threshold = step.threshold.toLocaleString(language)
  const gap = Math.max(step.threshold - rep.reputation, 0).toLocaleString(language)
  if (step.level === 1 && waitDays !== undefined) {
    return t(step.level < rep.tier ? 'reputationHero.silverPast' : 'reputationHero.silver', { threshold, gap, days: waitDays })
  }
  return t(step.level < rep.tier ? 'reputationHero.threshold' : 'reputationHero.required', { threshold, gap })
}

export function ReputationHero({ reputation: rep, waitDays }: { reputation: Reputation; waitDays?: number }) {
  const { t, i18n } = useTranslation()
  const language = i18n.language || 'zh-CN'
  const [preview, setPreview] = useState<number | null>(null)
  const tiers = rep.tiers ?? []
  const mine = tiers.find(step => step.level === rep.tier)
  const selected = tiers.find(step => step.level === preview) ?? mine
  const level = selected?.level ?? rep.tier
  const state = level === rep.tier ? 'current' : level < rep.tier ? 'past' : 'ahead'
  const progress = Number.isFinite(rep.progress) ? Math.min(1, Math.max(0, rep.progress)) : 0
  const fraction = state === 'current' ? progress : state === 'past' ? 1 :
    selected && selected.threshold > 0 ? Math.max(0, Math.min(1, rep.reputation / selected.threshold)) : 0
  const line = state === 'current' || !selected
    ? currentLine(rep, waitDays, language, t)
    : previewLine(selected, rep, waitDays, language, t)
  const currentIndex = tiers.findIndex(step => step.level === rep.tier)
  const fill = tiers.length > 1 && currentIndex >= 0 ? Math.min(1, (currentIndex + progress) / (tiers.length - 1)) : 0
  const hasArt = Number.isInteger(level) && level >= 0 && level < tierIcons.length

  return <section className={styles.hero} aria-label={t('deskAccount.achievements')} data-tier={level}>
    {hasArt && <div className={styles.scenery} aria-hidden="true" key={level}>
      <img className={styles.scene} src={`./tiers/scene-${level}.webp`} alt="" draggable={false} />
      {level > 0 && <img className={styles.effect} src={`./tiers/effect-${level}.svg`} alt="" draggable={false} />}
      <span className={styles.shade} />
      <img className={styles.art} src={`./tiers/art-${level}.webp`} alt="" draggable={false} />
    </div>}
    <div className={styles.content}>
      <div className={styles.top}>
        <div className={styles.details}>
          <h1>{t('deskAccount.achievements')}</h1>
          <div className={styles.rank}><strong>{tierName(selected, language) || rep.tier_name}</strong>
            <span data-current={state === 'current'}>{t('reputationHero.' + state)}</span>
          </div>
          {line && <p>{line}</p>}
          <div className={styles.progress}>{t(state === 'current' ? 'reputationHero.progress' : 'reputationHero.completed')}
            {' '}<b>{state === 'current' && !Number.isFinite(rep.progress) ? '—' : Math.round(fraction * 100) + '%'}</b>
            {state !== 'current' && <button type="button" onClick={() => setPreview(null)}>{t('reputationHero.back')}</button>}
          </div>
        </div>
        <div className={styles.score}>
          <span>{t('reputationHero.mine')}</span><strong>{rep.reputation?.toLocaleString(language) ?? '—'}</strong>
          <div className={styles.pills}>
            {Number.isFinite(rep.week) && <span>{rep.week > 0 && <ArrowUpRight size={12} aria-hidden="true" />}
              {t('reputationHero.week', { value: rep.week.toLocaleString(language, { signDisplay: 'exceptZero' }) })}</span>}
            {rep.pending > 0 && <span>{t('reputationHero.pending', { value: rep.pending.toLocaleString(language) })}</span>}
          </div>
        </div>
      </div>
      {tiers.length > 0 && <div className={styles.track} role="group" aria-label={t('reputationHero.tiers')}>
        <div className={styles.rail} aria-hidden="true" style={{ insetInline: (50 / tiers.length) + '%' }}>
          <span style={{ width: (100 * fill) + '%' }} />
        </div>
        {tiers.map(step => {
          const label = tierName(step, language)
          const status = step.level === rep.tier ? 'current' : step.level < rep.tier ? 'past' : 'ahead'
          return <button key={step.level} type="button" data-tier={step.level} data-state={status}
            aria-pressed={step.level === level} aria-label={label + ' · ' + t('reputationHero.' + status)} title={label}
            onClick={() => setPreview(step.level === rep.tier ? null : step.level)}>
            <span className={styles.dot}><svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor" fillRule="evenodd">
              <path d={tierIcons[step.level]} />
            </svg></span>
            <span className={styles.label}>{label}</span>
          </button>
        })}
      </div>}
    </div>
  </section>
}
