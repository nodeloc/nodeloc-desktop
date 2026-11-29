import { Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../../components/EmptyState'
import { formatRelativeTime } from '../../lib/format'
import styles from './PointsHistory.module.css'
import { LoadMoreFooter, RowsSkeleton, TabError } from './TabStates'
import type { PointsEntry } from './types'
import { usePointsHistory } from './use-profile'

/** The authenticated user's energy ledger. */
export function PointsHistory({ username }: { username: string }): React.JSX.Element {
  const { t } = useTranslation()
  const history = usePointsHistory(username)

  if (history.isPending) return <RowsSkeleton count={8} />
  if (history.isError && history.entries.length === 0) {
    return <TabError error={history.error} onRetry={() => void history.refetch()} />
  }
  if (history.entries.length === 0) return <EmptyState icon={<Zap />} title={t('profile.empty.points')} />

  return (
    <div className={styles.list}>
      {history.entries.map((entry) => (
        <PointsRow key={entry.id} entry={entry} />
      ))}
      <LoadMoreFooter
        hasNextPage={history.hasNextPage}
        isFetchingNextPage={history.isFetchingNextPage}
        isFetchNextPageError={history.isFetchNextPageError}
        fetchNextPage={history.fetchNextPage}
      />
    </div>
  )
}

function PointsRow({ entry }: { entry: PointsEntry }): React.JSX.Element {
  const { i18n } = useTranslation()
  const tone = entry.amount > 0 ? 'positive' : entry.amount < 0 ? 'negative' : 'neutral'
  const sign = entry.amount > 0 ? '+' : entry.amount < 0 ? '−' : ''
  const amount = new Intl.NumberFormat(i18n.language).format(Math.abs(entry.amount))
  const timestamp = entry.created_at

  return (
    <div className={styles.row}>
      <span className={styles.icon} data-tone={tone} aria-hidden="true">
        <Zap fill="currentColor" />
      </span>
      <div className={styles.body}>
        <p className={styles.description}>{entry.memo || entry.ref?.label || entry.kind}</p>
        {timestamp && (
          <time dateTime={timestamp} title={new Date(timestamp).toLocaleString(i18n.language)}>
            {formatRelativeTime(timestamp, i18n.language)}
          </time>
        )}
      </div>
      <span className={styles.amount} data-tone={tone}>
        {sign}
        {amount}
      </span>
    </div>
  )
}
