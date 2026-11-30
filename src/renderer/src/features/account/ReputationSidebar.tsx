import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Dialog } from '../../components/Dialog'
import { formatDateTime, formatRelativeTime } from '../../lib/format'
import { LoadState, More, ReferenceLink } from './AccountPanelParts'
import type { Badge, LedgerItem, Reputation, TaskOverview, useAchievements } from './use-achievements'
import styles from './AchievementsPage.module.css'

type AccountData = ReturnType<typeof useAchievements>

type LedgerLabels = { badges?: Badge[]; tasks?: TaskOverview['tasks'] }

function LedgerRows({ items, badges, tasks }: { items: LedgerItem[] } & LedgerLabels) {
  const { t, i18n } = useTranslation()
  return <ul className={styles.rows}>
    {items.map(item => {
      const kind = item.revoke ? 'revoke' : item.source === 'moderation' && item.amount > 0 ? 'refund' : item.source
      const source = t('reputation.source.' + kind, { defaultValue: kind })
      let label = item.title || item.memo || source
      if (!item.revoke && item.source === 'achievement') {
        const name = badges?.find(badge => badge.key === item.memo)?.name || item.title
        label = name ? t('reputation.badgeEarned', { name }) : source
      } else if (!item.revoke && item.source === 'task') {
        label = tasks?.find(task => task.key === item.memo)?.title || item.title || t('reputation.taskDone')
      }
      return <li key={item.id} className={styles.entry} data-pending={item.status === 'pending'}>
        <i className={styles.dot} data-source={kind} />
        <div>
          <ReferenceLink url={item.url} label={label} />
          {item.title && item.memo && (item.revoke || item.source === 'moderation') && <span> · {item.memo}</span>}
          <small>{source} · <time dateTime={item.created_at} title={formatDateTime(item.created_at, i18n.language)}>
            {formatRelativeTime(item.created_at, i18n.language)}</time>
            {item.status === 'pending' && ' · ' + t('deskAccount.pendingReputation')}
          </small>
        </div>
        <b className={styles.delta} data-sign={Math.sign(item.amount)}>
          {item.amount.toLocaleString(i18n.language, { signDisplay: 'exceptZero' })}
        </b>
      </li>
    })}
  </ul>
}

export function ReputationActivity({ ledger, badges, tasks }: { ledger: AccountData['ledger'] } & LedgerLabels) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const items = ledger.data?.pages.flatMap(page => page.items) ?? []
  const recent = ledger.data?.pages[0]?.items.slice(0, 5) ?? []
  return <section className={styles.box}>
    <h2>{t('reputation.recent')}</h2>
    {!ledger.data ? <LoadState error={ledger.error} retry={() => void ledger.refetch()} />
      : recent.length ? <>
        <LedgerRows items={recent} badges={badges} tasks={tasks} />
        <button className={styles.more} onClick={() => setOpen(true)}>{t('reputation.ledger')} <ChevronRight size={14}/></button>
      </> : <p className={styles.muted}>{t('reputation.empty')}</p>}
    <Dialog open={open} title={t('reputation.ledgerTitle')} width={520} onClose={() => setOpen(false)}>
      <p className={styles.muted}>{t('reputation.ledgerNote')}</p>
      <LedgerRows items={items} badges={badges} tasks={tasks} />
      {ledger.isFetchNextPageError ? <LoadState error={ledger.error} retry={() => void ledger.fetchNextPage()}/>
        : <More more={ledger.hasNextPage} busy={ledger.isFetchingNextPage} load={() => void ledger.fetchNextPage()} />}
    </Dialog>
  </section>
}

export function ReputationSources({ rep, rules }: { rep: Reputation; rules: AccountData['rules'] }) {
  const { t, i18n } = useTranslation()
  const { hash } = useLocation()
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (hash === '#rules' && details.current) {
      details.current.open = true
      details.current.scrollIntoView({ block: 'nearest' })
    }
  }, [hash, rules.data])
  const sources = rep.sources ?? []
  const share = (total: number) => Math.max(total, 0) / rep.reputation
  const policy = rules.data
  return <>
    <section className={styles.box}>
      <div className={styles.boxHead}><h2>{t('reputation.sources')}</h2><small>{t('reputation.total', { total: rep.reputation.toLocaleString(i18n.language) })}</small></div>
      {rep.reputation > 0 && sources.some(s => s.total > 0) && <div className={styles.stacked} aria-hidden="true">
        {sources.filter(s => s.total > 0).map(s => <i key={s.source} data-source={s.source}
          style={{ flexGrow: s.total }} />)}
      </div>}
      <dl className={styles.sources}>{sources.map(s => <div key={s.source}>
        <dt><i data-source={s.source}/>{t('reputation.source.' + s.source, { defaultValue: s.source })}</dt>
        <dd><b>{s.total.toLocaleString(i18n.language)}</b><small>{rep.reputation > 0
          ? share(s.total).toLocaleString(i18n.language, { style: 'percent', maximumFractionDigits: 0 }) : '—'}</small></dd>
      </div>)}</dl>
      {(policy || rules.isError) && <details className={styles.rules} ref={details} id="rules">
        <summary>{t('reputation.rules')} <ChevronDown size={15} /></summary>
        {policy ? <>
          {(['like', 'accept', 'featured', 'badge', 'task'] as const).map(source =>
            <p key={source}><strong>{t('reputation.source.' + (source === 'badge' ? 'achievement' : source))}</strong>
              {' · '}{t('reputation.' + source + 'Rule', { ...policy })}</p>)}
          <strong>{t('reputation.excluded')}</strong>
          <ul>{['ineligible', 'unread', 'exempt', 'invalid'].map(key => <li key={key}>{t('reputation.' + key, { ...policy })}</li>)}</ul>
        </> : <LoadState error={rules.error} retry={() => void rules.refetch()} />}
      </details>}
      <div className={styles.linkRow}><ReferenceLink label={t('reputation.permissions')} url="/permissions"/><ChevronRight size={14}/></div>
    </section>
    {rep.tier === 0 && !rep.onboarding_done_at && <div className={styles.linkRow}>
      <ReferenceLink label={policy ? t('reputation.onboarding', { days: policy.onboarding_wait_days }) : t('reputation.onboardingLink')} url="/onboarding"/>
      <ChevronRight size={14}/>
    </div>}
  </>
}
