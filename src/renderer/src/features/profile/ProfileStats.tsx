import { useTranslation } from 'react-i18next'
import { SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { formatCount } from '../../lib/format'
import styles from './ProfileStats.module.css'
import { useProfile } from './use-profile'

const STATS = [
  ['topic_count', 'profile.stats.topics'],
  ['post_count', 'profile.stats.replies'],
  ['votes_received', 'profile.stats.likesReceived'],
  ['days_visited', 'profile.stats.daysVisited']
] as const

/** Supporting numbers: when the summary is unavailable the strip is simply left out. */
export function ProfileStats({ username }: { username: string }): React.JSX.Element | null {
  const { t, i18n } = useTranslation()
  const summary = useProfile(username)

  if (summary.isPending) {
    return (
      <SkeletonGroup className={styles.strip}>
        {Array.from({ length: STATS.length + 1 }, (_, index) => (
          <SkeletonLine key={index} width={0.7} height={38} />
        ))}
      </SkeletonGroup>
    )
  }

  const stats = summary.data?.stats
  if (!stats) return null

  return (
    <dl className={styles.strip}>
      {STATS.map(([key, label]) => stats[key] == null ? null : (
        <div key={key} className={styles.stat}>
          <dt>{t(label)}</dt>
          <dd title={stats[key].toLocaleString(i18n.language)}>{formatCount(stats[key], i18n.language)}</dd>
        </div>
      ))}
    </dl>
  )
}
