import { Medal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../../components/EmptyState'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import styles from './BadgeGrid.module.css'
import { TabError } from './TabStates'
import { useUserBadges } from './use-profile'

const TIERS = ['bronze', 'bronze', 'silver', 'gold', 'rare']

export function BadgeGrid({ username }: { username: string }): React.JSX.Element {
  const { t } = useTranslation()
  const query = useUserBadges(username)
  const badges = query.data?.achievements ?? []

  if (query.isPending) {
    return (
      <SkeletonGroup className={styles.grid}>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className={styles.card}>
            <SkeletonCircle size={40} />
            <div className={styles.body}>
              <SkeletonLine width={0.5} height={14} />
              <SkeletonLine width={0.9} height={11} />
            </div>
          </div>
        ))}
      </SkeletonGroup>
    )
  }
  if (query.isError) return <TabError error={query.error} onRetry={() => void query.refetch()} />
  if (badges.length === 0) return <EmptyState icon={<Medal />} title={t('profile.empty.badges')} />

  return (
    <ul className={styles.grid}>
      {badges.map((badge) => (
        <li key={badge.key} className={styles.card}>
          <span className={styles.icon} data-tier={TIERS[badge.tier]} aria-hidden="true"><Medal /></span>
          <div className={styles.body}>
            <p className={styles.name}>{badge.name}</p>
            {badge.description && (
              <p className={styles.description} title={badge.description}>
                {badge.description}
              </p>
            )}
            <p className={styles.meta}>
              {badge.times > 1 && <span className={styles.times}>{t('profile.badgeTimes', { value: badge.times })}</span>}
              {badge.tier_name}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
