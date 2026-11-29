import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { absoluteUrl } from '../../../lib/discourse'
import { paths } from '../../../lib/routes'
import { UserAvatarLink } from '../../profile/UserAvatarLink'
import styles from './QuoteBlock.module.css'

interface QuoteBlockProps {
  username?: string
  displayName?: string
  avatarSrc?: string
  topicId?: number
  postNumber?: number
  children: ReactNode
}

export function QuoteBlock({ username, displayName, avatarSrc, topicId, postNumber, children }: QuoteBlockProps): React.JSX.Element {
  const { t } = useTranslation()
  const name = displayName || username
  const avatar = avatarSrc && <img className={styles.avatar} src={absoluteUrl(avatarSrc)} alt="" loading="lazy" />

  return (
    <aside className={styles.quote}>
      {name && (
        <header className={styles.header}>
          {username ? (
            <UserAvatarLink username={username} className={styles.name}>
              {avatar}{t('content.quoteFrom', { name })}
            </UserAvatarLink>
          ) : (
            <span className={styles.name}>{avatar}{t('content.quoteFrom', { name })}</span>
          )}
          {topicId && (
            <Link to={paths.topic(topicId, postNumber)} className={styles.jump} title={t('content.openQuote')}>
              <ExternalLink />
            </Link>
          )}
        </header>
      )}
      <div className={styles.body}>{children}</div>
    </aside>
  )
}
