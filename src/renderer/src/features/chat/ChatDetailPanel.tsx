import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { GroupRoster } from './ChatManagement'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { SkeletonLine } from '../../components/Skeleton'
import { absoluteUrl } from '../../lib/discourse'
import { paths } from '../../lib/routes'
import { useAuthState, useIsSignedIn } from '../account/use-session'
import { useFollowUser } from '../profile/use-follow'
import { useProfile } from '../profile/use-profile'
import { PrivateNote } from '../profile/PrivateNote'
import { SharedNodes } from '../profile/SharedNodes'
import { htmlToText } from './chat-text'
import { useChatStore } from './chat-store'
import type { ChatChannel } from './types'
import { useChatChannels } from './use-channels'
import styles from './ChatDetailPanel.module.css'

export function ChatDetailPanel({ channelId }: { channelId: number | string }): React.JSX.Element | null {
  return useIsSignedIn() ? <ChannelPanel route={String(channelId)} /> : null
}

function ChannelPanel({ route }: { route: string }): React.JSX.Element | null {
  const { data, isPending } = useChatChannels()
  if (route.startsWith('@')) return <PeerPanel username={route.slice(1)} />
  if (isPending) return <SkeletonLine width={0.7} />
  const channel = [...(data?.publicChannels ?? []), ...(data?.directChannels ?? [])].find(
    (c) => String(c.id) === route || '~' + c.slug === route
  )
  if (!channel) return null
  return channel.peer ? <PeerPanel username={channel.peer} /> : <Members channel={channel} />
}

function PeerPanel({ username }: { username: string }): React.JSX.Element {
  const { t } = useTranslation()
  const profile = useProfile(username)
  const auth = useAuthState()
  const follow = useFollowUser(username)
  const user = profile.data?.user
  return (
    <div className={styles.peer}>
      <div className={styles.cover}>{user?.cover_url && <img alt="" src={absoluteUrl(user.cover_url)} />}</div>
      <div className={styles.profile}>
        <Avatar username={username} template={user?.avatar_url} size={60} />
        <h2>
          {user?.name || username} {user?.tier_name && <small>{user.tier_name}</small>}
        </h2>
        <p className={styles.muted}>@{username}</p>
        {user?.bio_html && <p>{htmlToText(user.bio_html)}</p>}
        {profile.data && (
          <div className={styles.stats}>
            <span>
              <b>{profile.data.stats.topic_count}</b>
              {t('profile.stats.topics')}
            </span>
            <span>
              <b>{user?.follower_count}</b>
              {t('profile.followers')}
            </span>
            <span>
              <b>{new Date(profile.data.user.created_at).getFullYear()}</b>
              {t('chat.memberSince')}
            </span>
          </div>
        )}
        {auth.username && <>
          <SharedNodes account={auth.username} username={username} />
          <PrivateNote key={auth.username + ':' + username} owner={auth.username} username={username} />
        </>}
        <div className={styles.profileActions}>
          <Link className={styles.profileButton} to={paths.user(username)}>
            {t('chat.viewProfile')}
          </Link>
          {user && !user.viewer_blocked && (
            <Button size="sm" disabled={follow.isPending} onClick={() => follow.mutate(!user.viewer_following)}>
              {t(user.viewer_following ? 'profile.followingState' : 'profile.follow')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

type Member = { username: string; avatar?: string | null; name?: string; owner?: boolean }

function Members({ channel }: { channel: ChatChannel }): React.JSX.Element {
  const { t } = useTranslation()
  const group = channel.chatable_type === 'Group'
  const loaded = useChatStore((s) => s.loaded)
  const speakers = new Map<string, Member>()
  if (!group && loaded?.key === String(channel.id)) {
    for (const message of loaded.messages) {
      if (!message.deleted_at && !message.event && message.user.username)
        speakers.set(message.user.username, { username: message.user.username, avatar: message.user.avatar_template })
    }
  }
  const members = [...speakers.values()]
  return (
    <div className={styles.memberRail}>
      <header>
        <h2>{t('chat.memberList')}</h2>
        {channel.memberships_count != null && <span>{channel.memberships_count}</span>}
      </header>
      <section>
        <h3>{t(group ? 'chat.memberList' : 'chat.recentSpeakers')}</h3>
        {group && <GroupRoster key={channel.id} channel={channel}/>}
        {members.map((member) => (
          <Link className={styles.memberRow} key={member.username} to={paths.user(member.username)}>
            <Avatar username={member.username} template={member.avatar} size={32} />
            <span>{member.name || member.username}</span>
            {member.owner && <small>{t('chat.owner')}</small>}
          </Link>
        ))}
      </section>
    </div>
  )
}
