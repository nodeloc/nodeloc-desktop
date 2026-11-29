import {
  Bookmark,
  Clock3,
  FilePenLine,
  Flame,
  Gamepad2,
  Home,
  MessageCircle,
  Plus,
  Shield,
  Tags,
  Trophy,
  Users
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../components/Button'
import { useCurrentUser, useRequireSignIn } from '../features/account/use-session'
import { ChannelAvatar, UnreadBadge } from '../features/chat/ChannelAvatar'
import { NewDirectMessageDialog } from '../features/chat/NewDirectMessageDialog'
import { channelTitle, htmlToText } from '../features/chat/chat-text'
import { useSortedChannels } from '../features/chat/use-channels'
import { CustomFeedsSection } from '../features/social/PersonalSections'
import { paths } from '../lib/routes'
import { SiteResources } from './SiteResources'
import { SidebarHeader, SidebarLink, SidebarSection } from './SidebarNav'
import styles from './SidebarNav.module.css'

export function HomeSidebar(): React.JSX.Element {
  const { t } = useTranslation()
  const requireSignIn = useRequireSignIn()
  const me = useCurrentUser()
  const { directChannels } = useSortedChannels()
  const [newMessage, setNewMessage] = useState(false)

  return (
    <>
      <SidebarHeader>{t('nav.myHome')}</SidebarHeader>
      <SidebarSection>
        <SidebarLink to={paths.home()} icon={<Home />}>
          {t('nav.home')}
        </SidebarLink>
        <SidebarLink to={paths.feed('hot')} icon={<Flame />}>
          {t('feed.filters.hot')}
        </SidebarLink>
        <SidebarLink to="/following/people" icon={<Users />}>
          {t('nav.following')}
        </SidebarLink>
        <SidebarLink to={paths.feed('bookmarks')} icon={<Bookmark />}>
          {t('feed.filters.bookmarks')}
        </SidebarLink>
        <SidebarLink to="/history" icon={<Clock3 />}>
          {t('nav.history')}
        </SidebarLink>
        <SidebarLink to="/drafts" icon={<FilePenLine />}>
          {t('nav.drafts')}
        </SidebarLink>
      </SidebarSection>
      <CustomFeedsSection />
      <SidebarSection title={t('nav.more')}>
        <SidebarLink to="/rank" icon={<Trophy />}>
          {t('nav.rank')}
        </SidebarLink>
        {me?.can_review && (
          <SidebarLink to={paths.review()} icon={<Shield />}>
            {t('nodeMod.review')}
          </SidebarLink>
        )}
        <SidebarLink to="/games" icon={<Gamepad2 />}>
          {t('nav.games')}
        </SidebarLink>
        <SidebarLink to="/tags" icon={<Tags />}>
          {t('nav.tags')}
        </SidebarLink>
      </SidebarSection>
      <SidebarSection
        title={t('nav.directMessages')}
        action={
          <IconButton
            label={t('nav.newMessage')}
            size="sm"
            onClick={() => {
              if (requireSignIn()) setNewMessage(true)
            }}
          >
            <Plus />
          </IconButton>
        }
      >
        {directChannels.slice(0, 4).map((channel) => (
          <SidebarLink
            key={channel.id}
            to={channel.peer ? '/chat/@' + encodeURIComponent(channel.peer) : paths.chat(channel.id)}
            icon={<ChannelAvatar channel={channel} size={30} />}
            trailing={<UnreadBadge channel={channel} />}
          >
            {channelTitle(channel, me?.id)}
            <span className={styles.preview}>
              {htmlToText(channel.last_message?.excerpt ?? channel.last_message?.message ?? '')}
            </span>
          </SidebarLink>
        ))}
        <SidebarLink to={paths.chat()} icon={<MessageCircle />}>
          {t('nav.allMessages')}
        </SidebarLink>
      </SidebarSection>
      <SiteResources />
      <NewDirectMessageDialog open={newMessage} onClose={() => setNewMessage(false)} />
    </>
  )
}
