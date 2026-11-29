import { Calendar, Crown, MessageCircleMore, Pencil, ShieldCheck, UserCheck, UserMinus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { absoluteUrl } from '../../lib/discourse'
import { useOpenLink } from '../../lib/open-link'
import { formatCount } from '../../lib/format'
import { useAuthState, useCurrentUser, useRequireSignIn } from '../account/use-session'
import { useComposer } from '../composer/composer-store'
import { HoverSwapButton } from '../social/HoverSwapButton'
import styles from './ProfileHeader.module.css'
import { htmlToText } from './profile-text'
import type { ProfileResponse, ProfileUser } from './types'
import { useFollowUser } from './use-follow'

export function ProfileHeader({ user, stats, onOpenProfile, onNavigate }: { user: ProfileUser; stats?: ProfileResponse['stats']; onOpenProfile?: () => void; onNavigate?: () => void }): React.JSX.Element {
  const compact = Boolean(onOpenProfile)
  const openLink = useOpenLink()
  const { t, i18n } = useTranslation()
  const [bannerFailed, setBannerFailed] = useState(false)
  const auth = useAuthState()
  const currentUser = useCurrentUser()
  const myUsername = auth.status === 'signedIn' ? (currentUser?.username ?? auth.username) : undefined
  const isSelf = !!myUsername && myUsername.toLowerCase() === user.username.toLowerCase()

  const banner = user.cover_url
  const displayName = user.name?.trim() || user.username
  const bio = useMemo(() => (user.bio_html ? htmlToText(user.bio_html) : ''), [user.bio_html])
  const fullDate = (iso: string): string => new Date(iso).toLocaleString(i18n.language)

  return (
    <section className={styles.card} data-compact={compact || undefined}>
      <div className={styles.banner}>
        {banner && !bannerFailed && <img src={absoluteUrl(banner)} alt="" draggable={false} onError={() => setBannerFailed(true)} />}
      </div>
      <div className={styles.body}>
        <Avatar template={user.avatar_url} username={user.username} size={compact ? 60 : 72} className={styles.avatar} />
        <div className={styles.identity}>
          <h1 className={styles.name}>
            <span className={styles.nameText}>{displayName}</span>
            {user.tier_name && <span className={styles.chip} data-tone="accent">{user.tier_name}</span>}
            {user.role === 'admin' && <span className={styles.chip} data-tone="accent2"><Crown />{t('profile.admin')}</span>}
            {user.role === 'moderator' && <span className={styles.chip}><ShieldCheck />{t('profile.moderator')}</span>}
          </h1>
          <div className={styles.handle}>@{user.username}{user.title && <span>{user.title}</span>}</div>
          {bio && <p className={styles.bio}>{bio}</p>}
        </div>
        <dl className={styles.counts}>
          {stats && <Count label={t('profile.stats.topics')} value={stats.topic_count} />}
          {stats && !compact && <Count label={t('profile.stats.replies')} value={stats.post_count} />}
          <Count label={t('profile.followers')} value={user.follower_count} />
          {!compact && <Count label={t('profile.following')} value={user.following_count} />}
          {isSelf && <Count label={t('profile.energy')} value={currentUser?.gamification_score} highlight />}
        </dl>
        {compact && user.created_at && <div className={styles.joined} title={fullDate(user.created_at)}><Calendar />{t('profile.joined', { date: new Intl.DateTimeFormat(i18n.language, { year: 'numeric', month: 'short' }).format(new Date(user.created_at)) })}</div>}
        <div className={styles.actions}>
          {onOpenProfile && <Button onClick={onOpenProfile}>{t('profile.viewFullProfile')}</Button>}
          {isSelf ? <Button icon={<Pencil />} onClick={() => { onNavigate?.(); openLink('/settings#profile') }}>{t('profile.editProfile')}</Button> :
            <><FollowButton user={user} /><MessageButton user={user} /></>}
        </div>
      </div>
    </section>
  )
}

function Count({ label, value, highlight = false }: { label: string; value?: number; highlight?: boolean }): React.JSX.Element | null {
  const { i18n } = useTranslation()
  if (value === undefined) return null
  return (
    <div className={styles.count} data-highlight={highlight || undefined}>
      <dt>{label}</dt>
      <dd title={value.toLocaleString(i18n.language)}>{formatCount(value, i18n.language)}</dd>
    </div>
  )
}

/**
 * 关注, or 已关注 revealing 取消关注 on hover. Signed-out clicks open sign-in;
 * hidden when the server says this user can't be followed.
 */
export function FollowButton({ user }: { user: ProfileUser }): React.JSX.Element | null {
  const { t } = useTranslation()
  const signedIn = useAuthState().status === 'signedIn'
  const requireSignIn = useRequireSignIn()
  const follow = useFollowUser(user.username)

  if (signedIn && user.viewer_following) {
    return (
      <HoverSwapButton
        label={t('profile.followingState')}
        icon={<UserCheck />}
        hoverLabel={t('profile.unfollow')}
        hoverIcon={<UserMinus />}
        aria-busy={follow.isPending || undefined}
        onClick={() => {
          if (!follow.isPending) follow.mutate(false)
        }}
      />
    )
  }
  if (signedIn && user.viewer_blocked) return null

  return (
    <Button
      variant="primary"
      icon={<UserPlus />}
      aria-busy={follow.isPending || undefined}
      onClick={() => {
        if (requireSignIn() && !follow.isPending) follow.mutate(true)
      }}
    >
      {t('profile.follow')}
    </Button>
  )
}

/**
 * 发私信: opens the composer addressed to this user. Signed-out clicks open
 * sign-in; hidden when the server says you can't message them
 * (`can_send_private_message_to_user`).
 */
function MessageButton({ user }: { user: ProfileUser }): React.JSX.Element | null {
  const { t } = useTranslation()
  const signedIn = useAuthState().status === 'signedIn'
  const requireSignIn = useRequireSignIn()
  const openMessage = useComposer((state) => state.openMessage)

  if (signedIn && user.can_message === false) return null

  return (
    <Button
      icon={<MessageCircleMore />}
      onClick={() => {
        if (requireSignIn()) openMessage({ recipients: [user.username] })
      }}
    >
      {t('profile.message')}
    </Button>
  )
}

export function ProfileHeaderSkeleton(): React.JSX.Element {
  return (
    <SkeletonGroup className={styles.card}>
      <div className={styles.banner} />
      <div className={styles.body}>
        <div className={styles.topRow}>
          <SkeletonCircle size={96} />
        </div>
        <SkeletonLine width={0.32} height={22} />
        <SkeletonLine width={0.2} />
        <SkeletonLine width={0.56} />
        <SkeletonLine width={0.4} />
      </div>
    </SkeletonGroup>
  )
}
