import { CircleAlert, CircleUser, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { isApiErrorKind } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { NotFoundPage } from '../../layout/NotFoundPage'
import { PROFILE_TABS, paths, type ProfileTab } from '../../lib/routes'
import { useAuthState } from '../account/use-session'
import { ActivityList } from './ActivityList'
import { BadgeGrid } from './BadgeGrid'
import { PointsHistory } from './PointsHistory'
import { ProfileHeader, ProfileHeaderSkeleton } from './ProfileHeader'
import styles from './ProfilePage.module.css'
import { ProfileSide } from './ProfileSide'
import { ProfileCollections } from './ProfileCollections'
import { ProfileTabs } from './ProfileTabs'
import { useProfile } from './use-profile'

const isProfileTab = (value: string): value is ProfileTab => (PROFILE_TABS as readonly string[]).includes(value)

export function ProfilePage(): React.JSX.Element {
  const { username, tab = 'topics' } = useParams()
  if (!username || !isProfileTab(tab)) return <NotFoundPage />
  // Keyed so opening another user starts at the top with fresh local state.
  return <ProfileView key={username} username={username} tab={tab} />
}

function ProfileView({ username, tab }: { username: string; tab: ProfileTab }): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const errorMessage = useErrorMessage()
  const auth = useAuthState()
  const own = auth.status === 'signedIn' && auth.username?.toLowerCase() === username.toLowerCase()
  const profile = useProfile(username)

  if (profile.isPending) {
    return (
      <div className={styles.page}>
        <div className={styles.layout}>
          <div className={styles.main}>
            <ProfileHeaderSkeleton />
          </div>
        </div>
      </div>
    )
  }

  if (profile.isError) {
    const notFound = isApiErrorKind(profile.error, 'notFound')
    return (
      <div className={styles.page}>
        {notFound ? (
          <EmptyState
            icon={<CircleUser />}
            title={t('profile.notFound')}
            description={t('profile.notFoundDescription')}
            action={
              <Button variant="primary" onClick={() => navigate(paths.home())}>
                {t('profile.backHome')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={isApiErrorKind(profile.error, 'offline') ? <WifiOff /> : <CircleAlert />}
            title={errorMessage(profile.error)}
            action={
              <Button variant="primary" onClick={() => void profile.refetch()}>
                {t('common.retry')}
              </Button>
            }
          />
        )}
      </div>
    )
  }

  const { user } = profile.data

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        <div className={styles.main}>
          <ProfileHeader user={user} stats={profile.data.stats} />
          <ProfileTabs username={username} active={tab} />
          {tab === 'points' && !own ? <EmptyState title={t('profile.private')} /> : <TabContent username={username} tab={tab} />}
        </div>
        <ProfileSide user={user} stats={profile.data.stats} />
      </div>
    </div>
  )
}

function TabContent({ username, tab }: { username: string; tab: ProfileTab }): React.JSX.Element {
  switch (tab) {
    case 'bookmarks':
    case 'nodes':
      return <ProfileCollections username={username} tab={tab}/>
    case 'points':
      return <PointsHistory username={username} />
    case 'badges':
      return <BadgeGrid username={username} />
    default:
      return <ActivityList key={tab} username={username} tab={tab} />
  }
}
