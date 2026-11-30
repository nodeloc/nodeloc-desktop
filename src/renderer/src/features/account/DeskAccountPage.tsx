import { Award, Handshake, UserPlus, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useComposer } from '../composer/composer-store'
import { Button } from '../../components/Button'
import { useAuthState, useCurrentUser, useRequireSignIn } from './use-session'
import { EnergyPage } from './EnergyPage'
import { AchievementsPage } from './AchievementsPage'
import { TradesPage } from './TradesPage'
import { InvitesPage } from './InvitesPage'
import styles from './DeskAccount.module.css'
import shell from '../feed/TopicList.module.css'

const meta = {
  energy: { icon: Zap, component: EnergyPage },
  achievements: { icon: Award, component: AchievementsPage },
  trades: { icon: Handshake, component: TradesPage },
  invite: { icon: UserPlus, component: InvitesPage }
}
export function DeskAccountPage({ screen }: { screen: keyof typeof meta }) {
  const { t } = useTranslation()
  const auth = useAuthState()
  const user = useCurrentUser()
  const requireSignIn = useRequireSignIn()
  const { icon: Icon, component: View } = meta[screen]
  const hasPageHeading = auth.status === 'signedIn' && (screen === 'achievements' || screen === 'energy')
  return (
    <section className={shell.page}>
      {!hasPageHeading && <header className={shell.toolbar}>
        <h1 className={shell.title}>
          <Icon />
          {t('deskAccount.' + screen)}
        </h1>
        {screen === 'energy' && <span className={shell.subtitle}>{t('deskAccount.energyNote')}</span>}
        {screen === 'trades' && user?.can_create_trade && (
          <Button
            variant="primary"
            className={styles.web}
            onClick={() => useComposer.getState().openNewTopic({ trade: true })}
          >
            {t('deskAccount.publishTrade')}
          </Button>
        )}
      </header>}
      {auth.status === 'signedIn' ? (
        <div className={styles.scroll}>
          <View key={auth.username} username={auth.username ?? ''} />
        </div>
      ) : (
        <div className={styles.state}>
          <Button onClick={() => requireSignIn()}>{t('deskFeed.noAccess')}</Button>
        </div>
      )}
    </section>
  )
}
