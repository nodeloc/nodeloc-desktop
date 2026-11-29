import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { RepostSummary } from '../../api/types'
import { absoluteUrl } from '../../lib/discourse'
import { paths } from '../../lib/routes'
import styles from './TopicShare.module.css'

export function RepostSource({ source, compact = false }: { source: RepostSummary; compact?: boolean }) {
  const { t } = useTranslation()
  if (source.unavailable || !['ok', 'gated'].includes(source.state))
    return <p className={styles.unavailable}>{t('deskAccount.originUnavailable')}</p>
  return (
    <Link className={compact ? styles.sourceLine : styles.source} to={paths.topic(source.id)}>
      <small>
        {t('deskAccount.origin')} {source.node_slug && 'n/' + source.node_slug}
        {source.author && ' · u/' + source.author}
      </small>
      {!compact && (
        <>
          <b>{source.title}</b>
          {source.state === 'ok' && (
            <>
              {source.excerpt && <span>{source.excerpt}</span>}
              {source.image_url && !source.adult && <img alt="" src={absoluteUrl(source.image_url)} loading="lazy" />}
              <small>
                {source.footer ||
                  t('deskAccount.originCounts', { votes: source.vote_score || 0, replies: source.reply_count || 0 })}
              </small>
            </>
          )}
        </>
      )}
    </Link>
  )
}
