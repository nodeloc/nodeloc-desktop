import { Heart, MessageCircle, MessagesSquare, SquarePen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCategoryIndex } from '../../api/site'
import type { Category } from '../../api/types'
import type { ActivityItem } from './types'
import { EmptyState } from '../../components/EmptyState'
import { formatRelativeTime } from '../../lib/format'
import { paths } from '../../lib/routes'
import styles from './ActivityList.module.css'
import { LoadMoreFooter, RowsSkeleton, TabError } from './TabStates'
import { useUserActions, type ActivityTab } from './use-profile'

type ActionKind = 'topic' | 'reply' | 'like'

const ACTION_ICONS = { topic: SquarePen, reply: MessageCircle, like: Heart }

export function ActivityList({ username, tab }: { username: string; tab: ActivityTab }): React.JSX.Element {
  const { t } = useTranslation()
  const list = useUserActions(username, tab)
  const categories = useCategoryIndex()

  if (list.isPending) return <RowsSkeleton count={8} />
  if (list.isError && list.actions.length === 0) {
    return <TabError error={list.error} onRetry={() => void list.refetch()} />
  }
  if (list.private) return <EmptyState title={t('profile.private')} />
  if (!list.hasNextPage && list.actions.length === 0) return <EmptyState icon={<MessagesSquare />} title={t(`profile.empty.${tab}`)} />

  return (
    <div className={styles.list}>
      {list.actions.map((action) => (
        <ActivityRow key={`${action.topic_id}:${action.post_number}`} action={action} kind={tab === 'likes' ? 'like' : action.post_number === 1 ? 'topic' : 'reply'} category={categories?.bySlug.get(action.node_slug)} />
      ))}
      <LoadMoreFooter
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        isFetchNextPageError={list.isFetchNextPageError}
        fetchNextPage={list.fetchNextPage}
      />
    </div>
  )
}

function ActivityRow({ action, kind, category }: { action: ActivityItem; kind: ActionKind; category?: Category }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const excerpt = action.adult ? undefined : action.excerpt
  const Icon = ACTION_ICONS[kind]

  return (
    <article className={styles.row}>
      <span className={styles.icon} data-kind={kind} aria-hidden="true">
        <Icon />
      </span>
      <div className={styles.body}>
        <div className={styles.meta}>
          <span>{kind === 'like' ? t('profile.actions.like', { username: action.author }) : t(`profile.actions.${kind}`)}</span>
          {category && (
            <Link to={paths.node(category.slug)} className={styles.node}>
              <span className={styles.nodeDot} style={{ background: `#${category.color}` }} />
              {category.name}
            </Link>
          )}
          <time dateTime={action.created_at} title={new Date(action.created_at).toLocaleString(i18n.language)}>
            {formatRelativeTime(action.created_at, i18n.language)}
          </time>
        </div>
        <Link to={paths.topic(action.topic_id, action.post_number)} className={styles.title}>
          {action.topic_title}
        </Link>
        {excerpt && <p className={styles.excerpt}>{excerpt}</p>}
      </div>
    </article>
  )
}
