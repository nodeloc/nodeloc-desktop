import { useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { LoadState, Metrics, More, ReferenceLink, TableLabels } from './AccountPanelParts'
import { EnergyActions, type TransferTerms } from './EnergyActions'
import styles from './DeskAccount.module.css'
import shell from '../feed/TopicList.module.css'

interface AccountPoints {
  balance: number
  transfer?: TransferTerms
  earn_ways: { kind: string; label: string; amount: number | null; min?: number; max?: number }[]
}
interface Summary {
  month: string
  income: number
  expense: number
  week_income: number
  active_months: string[]
}
interface Ledger {
  entries: {
    id: number
    amount: number
    memo?: string
    kind: string
    ref?: { label: string; url?: string }
    created_at: string
  }[]
  next_before?: number
}

export function EnergyPage({ username }: { username: string }) {
  const { t, i18n } = useTranslation()
  const [month, setMonth] = useState('')
  const [direction, setDirection] = useState('')
  const points = useQuery({
    queryKey: ['desk-account', username, 'points'],
    queryFn: () => apiRequest<AccountPoints>({ path: '/api/v1/points' })
  })
  const summary = useQuery({
    queryKey: ['desk-account', username, 'points-summary', month],
    queryFn: () => apiRequest<Summary>({ path: '/api/v1/points/summary', query: { month: month || undefined } })
  })
  const ledger = useInfiniteQuery({
    queryKey: ['desk-account', username, 'points-ledger', month, direction],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      apiRequest<Ledger>({
        path: '/api/v1/points/history',
        query: { month: month || undefined, direction: direction || undefined, before: pageParam || undefined }
      }),
    getNextPageParam: (page) => page.next_before || undefined
  })
  if (!points.data || !summary.data)
    return (
      <LoadState
        error={points.error || summary.error}
        retry={() => {
          void points.refetch()
          void summary.refetch()
        }}
      />
    )
  const rows = ledger.data?.pages.flatMap((p) => p.entries) ?? []
  return (
    <div className={styles.body}>
      <div className={styles.withSide}>
        <div>
          <div className={styles.card}>
            <Metrics
              items={[
                [t('deskAccount.balance'), points.data.balance],
                [summary.data.month + ' · ' + t('deskAccount.income'), '+' + summary.data.income],
                [summary.data.month + ' · ' + t('deskAccount.expense'), '−' + summary.data.expense],
                [t('deskAccount.weekly'), '+' + summary.data.week_income]
              ]}
            />
            <EnergyActions username={username} balance={points.data.balance} terms={points.data.transfer} />
          </div>
          <div className={styles.section}>
            <h2>{t('deskAccount.ledger')}</h2>
            <div className={styles.options}>
              {[
                ['', 'all'],
                ['in', 'income'],
                ['out', 'expense']
              ].map(([v, l]) => (
                <button key={v} className={styles.pill} aria-pressed={direction === v} onClick={() => setDirection(v)}>
                  {t('deskAccount.' + l)}
                </button>
              ))}
            </div>
            <select
              className={shell.select}
              aria-label={t('deskAccount.month')}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              <option value="">{t('deskAccount.allTime')}</option>
              {summary.data.active_months.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          {ledger.error || ledger.isPending ? (
            <LoadState error={ledger.error} retry={() => void ledger.refetch()} />
          ) : (
            <div className={styles.table} data-table="energy">
              <TableLabels
                labels={[
                  t('deskAccount.item'),
                  t('deskAccount.description'),
                  t('deskAccount.date'),
                  t('deskAccount.change')
                ]}
              />
              {rows.length ? (
                rows.map((e) => (
                  <div className={styles.row} key={e.id}>
                    <div>
                      <ReferenceLink label={e.ref?.label || e.memo || e.kind} url={e.ref?.url} />
                    </div>
                    <span className={styles.note}>{e.memo || e.kind}</span>
                    <time className={styles.note} dateTime={e.created_at}>
                      {new Date(e.created_at).toLocaleDateString(i18n.language)}
                    </time>
                    <span className={styles.num} data-positive={e.amount > 0}>
                      {e.amount > 0 ? '+' : ''}
                      {e.amount}
                    </span>
                  </div>
                ))
              ) : (
                <p className={styles.state}>{t('deskAccount.empty')}</p>
              )}
            </div>
          )}
          <More more={ledger.hasNextPage} busy={ledger.isFetchingNextPage} load={() => void ledger.fetchNextPage()} />
        </div>
        <aside className={styles.side}>
          <h2>{t('deskAccount.earn')}</h2>
          {points.data.earn_ways?.map((w) => (
            <div className={styles.row} key={w.kind}>
              {w.label}
              <span>
                {w.amount != null ? '+' + w.amount : w.min != null && w.max != null ? w.min + '–' + w.max : ''}
              </span>
            </div>
          ))}
        </aside>
      </div>
    </div>
  )
}
