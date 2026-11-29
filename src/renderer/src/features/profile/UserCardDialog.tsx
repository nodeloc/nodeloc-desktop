import { Ban, CircleAlert, Ellipsis, Flag, Shield, UserPlus, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useErrorMessage } from '../../api/use-error-message'
import { Button, IconButton } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { DropdownMenu, type MenuItem } from '../../components/DropdownMenu'
import { EmptyState } from '../../components/EmptyState'
import { paths } from '../../lib/routes'
import { useAccountPermissions, useAuthState, useRequireSignIn } from '../account/use-session'
import { FlagDialog, type FlagTarget } from '../interactions/FlagDialog'
import { SharedNodes } from './SharedNodes'
import { PrivateNote } from './PrivateNote'
import { InviteToNodeDialog } from './InviteToNodeDialog'
import { ProfileHeader, ProfileHeaderSkeleton } from './ProfileHeader'
import { UserScreenDialog } from './UserScreenDialog'
import { useProfile } from './use-profile'
import styles from './UserCardDialog.module.css'

interface UserCardDialogProps {
  username: string
  anchor: HTMLElement | null
  onClose: () => void
  reportTarget?: FlagTarget
}

type SecondaryDialog = 'screen' | 'report' | 'invite' | null

/** Discord-style compact profile shown from an avatar click. */
export function UserCardDialog({ username, anchor, onClose, reportTarget }: UserCardDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const errorMessage = useErrorMessage()
  const auth = useAuthState()
  const me = auth.status === 'signedIn' ? auth.username : undefined
  const requireSignIn = useRequireSignIn()
  const permissions = useAccountPermissions().data?.permissions
  const profile = useProfile(username)
  const [secondary, setSecondary] = useState<SecondaryDialog>(null)

  const openFullProfile = (): void => {
    onClose()
    navigate(paths.user(username))
  }

  const user = profile.data?.user
  const isSelf = Boolean(me && me.toLowerCase() === username.toLowerCase())
  const signedInAction = (dialog: Exclude<SecondaryDialog, null>): (() => void) => () => {
    if (requireSignIn()) setSecondary(dialog)
  }
  const menu: Array<MenuItem | 'separator'> = [
    {
      key: 'screen',
      label: t('profile.screen.action'),
      icon: <Ban />,
      disabled: !user || isSelf,
      onSelect: signedInAction('screen')
    },
    {
      key: 'report',
      label: t('profile.report'),
      icon: <Flag />,
      disabled: !reportTarget || isSelf,
      danger: true,
      onSelect: signedInAction('report')
    },
    'separator',
    { key: 'profile', label: t('profile.viewFullProfile'), icon: <UserRound />, onSelect: openFullProfile },
    {
      key: 'invite',
      label: t('profile.invite.action'),
      icon: <UserPlus />,
      disabled: !user?.viewer_following || isSelf || user.viewer_blocked,
      onSelect: signedInAction('invite')
    }
  ]

  if (user && !isSelf && permissions?.includes('admin.users')) {
    menu.push({
      key: 'moderate', label: t('profile.moderate'), icon: <Shield />,
      onSelect: () => {
        onClose()
        navigate(paths.adminUser(user.id))
      }
    })
  }

  return (
    <>
      <Dialog open onClose={onClose} title={t('profile.cardTitle', { username })} width={320} anchor={anchor} bare>
        <div className={styles.content} data-user-card={username}>
          <div className={styles.moreMenu}>
            <DropdownMenu
              items={menu}
              trigger={({ open, toggle }) => (
                <IconButton
                  label={t('profile.moreActions')}
                  className={styles.moreButton}
                  aria-haspopup="menu"
                  aria-expanded={open}
                  onClick={toggle}
                >
                  <Ellipsis strokeWidth={2.5} />
                </IconButton>
              )}
            />
          </div>
          {profile.isPending && <ProfileHeaderSkeleton />}
          {profile.isError && (
            <EmptyState
              icon={<CircleAlert />}
              title={errorMessage(profile.error)}
              action={
                <Button variant="primary" onClick={() => void profile.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          )}
          {user && <ProfileHeader user={user} stats={profile.data?.stats} onOpenProfile={openFullProfile} onNavigate={onClose} />}
          {user && me && !isSelf && <SharedNodes account={me} username={username} onOpen={onClose} />}
          {user && me && !isSelf && <PrivateNote key={me + '/' + username} owner={me} username={username}/>}
        </div>
      </Dialog>
      {secondary === 'screen' && user && <UserScreenDialog user={user} onClose={() => setSecondary(null)} />}
      {secondary === 'report' && reportTarget && <FlagDialog target={reportTarget} open onClose={() => setSecondary(null)} />}
      {secondary === 'invite' && <InviteToNodeDialog username={username} onClose={() => setSecondary(null)} />}
    </>
  )
}
