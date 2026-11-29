import { Award, Bell, CircleAlert, Handshake, LogIn, LogOut, Settings, User, UserPlus, Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button, IconButton } from '../components/Button'
import { SignOutDialog } from '../features/account/SignOutDialog'
import { DropdownMenu } from '../components/DropdownMenu'
import { CheckInButton } from '../features/account/CheckInButton'
import { useSignInDialog } from '../features/account/sign-in-store'
import { useAuthState, useCurrentUser } from '../features/account/use-session'
import { formatCount } from '../lib/format'
import { paths } from '../lib/routes'
import { PresenceSwitcher } from '../features/account/PresenceSwitcher'
import { Hexagon, Shield } from 'lucide-react'
import { ThemeMenuButton } from './ThemeSwitcher'
import styles from './UserBar.module.css'

/** Bottom of the sidebar: the account, with check-in, appearance and the account menu beside it. */
export function UserBar(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const auth = useAuthState()
  const user = useCurrentUser()
  const showSignIn = useSignInDialog((state) => state.show)
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)
  let account: React.JSX.Element
  if (auth.status === 'signedIn') {
    const username = user?.username ?? auth.username ?? ''
    account = (
      <div className={styles.userBar}>
        <DropdownMenu
          placement="top"
          align="start"
          portal
          className={styles.accountMenu}
          trigger={({ toggle, open }) => (
            <button
              type="button"
              aria-label={t('account.menu')}
              aria-haspopup="menu"
              aria-expanded={open}
              className={styles.identity}
              onClick={toggle}
            >
              <Avatar template={user?.avatar_template} username={username} size={34} />
              <span className={styles.userText}>
                <span className={styles.userName}>{user?.name || username}</span>
                <span className={styles.userHint}>
                  {t('account.energy', {
                    value: user?.gamification_score == null ? '—' : formatCount(user.gamification_score, i18n.language)
                  })}
                </span>
              </span>
            </button>
          )}
          header={
            <>
              <div className={styles.accountHeading}>
                <Avatar template={user?.avatar_template} username={username} size={38} />
                <div>
                  <b>{user?.name || username}</b>
                  <small>@{username}</small>
                </div>
              </div>
              <PresenceSwitcher/>
            </>
          }
          items={[
            {
              key: 'profile',
              label: t('settings.menu.viewProfile'),
              icon: <User />,
              onSelect: () => navigate(paths.user(username))
            },
            {
              key: 'my-nodes', label: t('settings.menu.myNodes'), icon: <Hexagon/>, onSelect: () => navigate('/my/nodes')
            },
            {
              key: 'achievements',
              label: t('settings.menu.rep'),
              icon: <Award />,
              onSelect: () => navigate('/achievements')
            },
            { key: 'energy', label: t('settings.menu.energy'), icon: <Zap />, onSelect: () => navigate('/energy') },
            { key: 'trades', label: t('settings.menu.trades'), icon: <Handshake />, onSelect: () => navigate('/trades') },
            { key: 'invites', label: t('settings.menu.invite'), icon: <UserPlus />, onSelect: () => navigate('/invites') },
            'separator',
            { key: 'inbox', label: t('settings.menu.notifications'), icon: <Bell />, onSelect: () => navigate(paths.inbox()) },
            {
              key: 'settings',
              label: t('settings.title'),
              icon: <Settings />,
              onSelect: () => navigate(paths.settings())
            },
            ...(user?.can_enter_admin ? [{
              key: 'admin', label: t('settings.menu.admin'), icon: <Shield />, onSelect: () => navigate(paths.admin())
            }] : []),
            'separator',
            {
              key: 'sign-out',
              label: t('account.signOut'),
              icon: <LogOut />,
              danger: true,
              onSelect: () => setConfirmingSignOut(true)
            }
          ]}
        />
        <div className={styles.tools}>
          {user && <CheckInButton key={user.id} userId={user.id} />}
          <IconButton label={t('settings.title')} size="sm" onClick={() => navigate(paths.settings())}>
            <Settings />
          </IconButton>
        </div>
      </div>
    )
  } else if (auth.status === 'expired') {
    account = (
      <div className={styles.userBar}>
        <CircleAlert className={styles.warning} />
        <span className={styles.userText}>
          <span className={styles.userName}>{t('account.expiredTitle')}</span>
          <span className={styles.userHint}>{auth.username}</span>
        </span>
        <div className={styles.tools}>
          <Button size="sm" variant="primary" onClick={showSignIn}>
            {t('account.signInAgain')}
          </Button>
          <ThemeMenuButton />
        </div>
      </div>
    )
  } else {
    account = (
      <div className={styles.userBar}>
        <Avatar username={t('sidebar.guest')} size={32} />
        <span className={styles.userText}>
          <span className={styles.userName}>{t('sidebar.guest')}</span>
          <span className={styles.userHint}>
            {auth.status === 'pending' ? t('account.waiting') : t('sidebar.guestHint')}
          </span>
        </span>
        <div className={styles.tools}>
          <Button size="sm" variant="primary" icon={<LogIn strokeWidth={2.5} />} onClick={showSignIn}>
            {t('account.signIn')}
          </Button>
          <ThemeMenuButton />
          <IconButton label={t('settings.title')} size="sm" onClick={() => navigate(paths.settings())}>
            <Settings />
          </IconButton>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.footer}>
      {account}
      <SignOutDialog open={confirmingSignOut} onClose={()=>setConfirmingSignOut(false)}/>
    </div>
  )
}
