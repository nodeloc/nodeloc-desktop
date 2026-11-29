import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useOpenLink } from '../lib/open-link'
import { apiRequest } from '../api/client'
import { useCurrentUser } from '../features/account/use-session'
import styles from './TitleBar.module.css'

interface GuideProgress { state: string; done: number; total: number }

export function OnboardingEntry(): React.JSX.Element | null {
  const { t } = useTranslation()
  const openLink = useOpenLink()
  const user = useCurrentUser()
  const progress = useQuery({
    queryKey: ['onboarding', user?.username],
    queryFn: () => apiRequest<GuideProgress>({ path: '/api/v1/me/onboarding', expectedUsername: user?.username }),
    enabled: user?.trust_level === 0,
    staleTime: 30_000,
    refetchOnWindowFocus: 'always'
  }).data
  if (user?.trust_level !== 0 || !progress || !['todo', 'waiting'].includes(progress.state)) return null
  return <button type="button" className={styles.guide} onClick={() => openLink('/onboarding')}>
    {t('nav.onboarding')} <span>{progress.done} / {progress.total}</span>
  </button>
}
