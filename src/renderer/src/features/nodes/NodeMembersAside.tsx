import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { UserAvatarButton } from '../profile/UserAvatarButton'
import { useNode } from './use-node'
import styles from '../../layout/RecentTopicsCard.module.css'

export function NodeMembersAside({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const { data } = useNode(slug)
  if (!data) return null
  const mods = data.category.moderators ?? []
  return (
    <div className={styles.memberPanel}>
      <header className={styles.memberHeading}>
        <Users size={17} />
        <strong>{t('deskFeed.members')}</strong>
        {data.category.online_count != null && (
          <span className={styles.online}>{t('deskFeed.online', { count: data.category.online_count })}</span>
        )}
      </header>
      {mods.length > 0 && (
        <section className={styles.memberList}>
          <h2>
            {t('deskFeed.moderators')} · {mods.length}
          </h2>
          {mods.map((mod) => (
            <div key={mod.username} className={styles.member}>
              <UserAvatarButton user={mod} size={34} />
              <span>{mod.username}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
