import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { paths } from '../../lib/routes'
import styles from '../feed/TopicList.module.css'

export function NodeViewTabs({ slug, tag }: { slug: string; tag?: string }) {
  const { t } = useTranslation()
  const tags = useQuery({ queryKey: ['node-tags', slug], queryFn: () =>
    apiRequest<{ tags: { name: string; label?: string }[] }>({ path: '/api/v1/nodes/' + encodeURIComponent(slug) + '/tags' }), staleTime: 60_000 })
  return (
    <nav aria-label={t('nodes.sidebar.views')} style={{ display: 'flex', gap: 4 }}>
      {(['latest', 'new', 'hot', 'featured', 'unanswered'] as const).map((view) => (
        <NavLink key={view} to={tag ? paths.nodeTag(slug, tag, view) : paths.node(slug, view)} end className={styles.tab}>
          {t(view === 'latest' ? 'deskFeed.replySort' : view === 'new' ? 'deskFeed.newSort' : view === 'unanswered' ? 'nodeMod.unanswered' : 'feed.filters.' + view)}
        </NavLink>
      ))}
      {tags.data?.tags.map(option => <NavLink key={option.name} className={styles.tab} to={paths.nodeTag(slug, option.name)}>{option.label || option.name}</NavLink>)}
    </nav>
  )
}
