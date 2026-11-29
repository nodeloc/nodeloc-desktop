import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '../../components/Button'
import { NodeInviteDialog } from './NodeInviteDialog'
import { useTranslation } from 'react-i18next'
import { SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { absoluteUrl } from '../../lib/discourse'
import { formatCount } from '../../lib/format'
import { ModToolsButton } from '../node-mod/ModToolsButton'
import { JoinButton } from './JoinButton'
import { NodeBadges } from './NodeBadges'
import { NotificationLevelMenu } from './NotificationLevelMenu'
import styles from './NodeHeader.module.css'
import type { NodeCategory } from './types'

export function NodeHeader({ category }: { category: NodeCategory }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [inviting, setInviting] = useState(false)
  const banner = category.uploaded_background ?? category.uploaded_background_dark
  return (
    <header className={styles.header}>
      {banner && (
        <picture className={styles.banner}>
          {category.uploaded_background_dark && (
            <source media="(prefers-color-scheme: dark)" srcSet={absoluteUrl(category.uploaded_background_dark.url)} />
          )}
          <img src={absoluteUrl(banner.url)} alt="" />
        </picture>
      )}
      <div className={styles.actions}>
        {(category.is_joined || category.can_edit_community) && <IconButton size="sm" label={t('nodeMod.inviteMembers')} onClick={() => setInviting(true)}><UserPlus /></IconButton>}
        <ModToolsButton category={category} />
        <NotificationLevelMenu category={category} />
        <JoinButton node={category} size="sm" />
      </div>
      {inviting && <NodeInviteDialog slug={category.slug} onClose={() => setInviting(false)} />}
      <h2>
        {category.name}
        <NodeBadges verified={category.community_verified} official={category.community_official} />
      </h2>
      <p>
        n/{category.slug}
        {category.member_count != null &&
          ' · ' + t('nodes.members', { value: formatCount(category.member_count, i18n.language) })}
        {category.online_count != null && ' · ' + t('deskFeed.online', { count: category.online_count })}
      </p>
    </header>
  )
}

export function NodeHeaderSkeleton(): React.JSX.Element {
  return (
    <SkeletonGroup className={styles.header}>
      <SkeletonLine width={0.6} height={20} />
      <SkeletonLine width={0.9} />
    </SkeletonGroup>
  )
}
