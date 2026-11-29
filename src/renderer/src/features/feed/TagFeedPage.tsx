import { Hash, Tag } from 'lucide-react'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useAuthState, useRequireSignIn } from '../account/use-session'
import { useTagCatalog, useTagFollow } from '../discover/tag-catalog'
import styles from '../discover/TagViews.module.css'
import { InlineRetry } from '../nodes/NodeLoadError'
import { tagSource } from './topic-list-source'
import { TopicList } from './TopicList'

export function TagFeedPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { slug = '' } = useParams()
  const [search] = useSearchParams()
  const filter = search.get('filter') || ''
  const page = Number(search.get('page')) || 1
  const auth = useAuthState()
  const username = auth.status === 'signedIn' ? (auth.username ?? null) : null
  const requireSignIn = useRequireSignIn()
  const follow = useTagFollow()
  const catalog = useTagCatalog()
  const tag = catalog.data?.tags.find((item) => item.name === slug)
  const source = useMemo(() => tagSource(slug), [slug])
  const info = useQuery({
    queryKey: ['tag-detail', username, slug, filter, page],
    queryFn: () => window.nodeloc.siteViews.tag(slug, username, filter, page),
    enabled: !!slug,
    retry: false
  })
  if (info.isPending) return <Spinner />
  if (info.isError)
    return (
      <div className={styles.page}>
        <InlineRetry error={info.error} onRetry={() => void info.refetch()} />
        <TopicList
          key={slug}
          source={source}
          title={
            <>
              <Hash />
              {slug}
            </>
          }
        />
      </div>
    )
  const data = info.data
  const href = (url: string) => paths.tag(slug) + new URL(url, 'https://www.nodeloc.com').search
  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <Link to="/tags">‹ {t('settings.menu.allTags')}</Link>
        <div className={styles.columns}>
          <main>
            <header className={styles.title}>
              <div>
                {tag?.group && <Link to="/tags">{tag.group}</Link>}
                <h1>
                  <Tag size={20} /> #{data.label || slug}
                </h1>
                {data.description && <p>{data.description}</p>}
                <p>
                  {tag && t('discover.topicCount', { count: tag.topic_count })} ·{' '}
                  {t('settings.menu.tagFollowers', { count: data.followers })}
                </p>
              </div>
              <Button
                aria-pressed={data.following}
                disabled={follow.isPending}
                onClick={() => {
                  if (requireSignIn()) follow.mutate({ name: slug, on: !data.following })
                }}
              >
                {t(data.following ? 'settings.menu.tagFollowing' : 'settings.menu.tagFollow')}
              </Button>
            </header>
            <nav className={styles.filters}>
              {data.filters.map((f) => (
                <Link
                  key={f.href}
                  aria-current={
                    (new URL(f.href, 'https://www.nodeloc.com').searchParams.get('filter') || '') === filter
                      ? 'page'
                      : undefined
                  }
                  to={href(f.href)}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
            {data.topics.length === 0 && <EmptyState title={t('discover.empty')} />}
            {data.topics.map((row) => (
              <article className={styles.row} key={row.id}>
                <div>
                  <Link className={styles.headline} to={paths.topic(row.id)}>
                    {row.title}
                  </Link>
                  <div className={styles.meta}>
                    {row.solved && <span>{row.solved}</span>}
                    {row.node && <Link to={paths.node(row.node)}>n/{row.node}</Link>}
                    {row.author && <Link to={paths.user(row.author)}>u/{row.author}</Link>}
                    {row.time && <span>{row.time}</span>}
                    {row.tags.map((tag) => (
                      <Link key={tag.name} to={paths.tag(tag.name)}>
                        {tag.label}
                      </Link>
                    ))}
                  </div>
                </div>
                <Link to={paths.topic(row.id)} aria-label={t('settings.menu.topicReplies', { count: row.replies })}>
                  {row.replies}
                </Link>
              </article>
            ))}
            <nav className={styles.pager}>
              {data.previous && <Link to={href(data.previous)}>{t('settings.menu.prevPage')}</Link>}
              {data.next && <Link to={href(data.next)}>{t('settings.menu.nextPage')}</Link>}
            </nav>
          </main>
          <aside className={styles.aside}>
            <section>
              <h2>
                {t('settings.menu.tagAbout')} #{data.label || slug}
              </h2>
              {data.description && <p>{data.description}</p>}
              {tag?.node_slug && <Link to={paths.node(tag.node_slug)}>n/{tag.node_slug}</Link>}
              {!!data.rules.length && (
                <ol>
                  {data.rules.map((rule, i) => (
                    <li key={i}>{rule}</li>
                  ))}
                </ol>
              )}
            </section>
            <section>
              <h2>
                {t(
                  data.filters.some((f) => f.href.includes('filter=solved'))
                    ? 'settings.menu.tagAnswers'
                    : 'settings.menu.tagLeaders'
                )}
              </h2>
              {data.leaders.length ? (
                data.leaders.map((person) => (
                  <p className={styles.between} key={person.username}>
                    <Link to={paths.user(person.username)}>{person.username}</Link>
                    <small>{person.detail}</small>
                  </p>
                ))
              ) : (
                <p>{t('settings.menu.empty')}</p>
              )}
            </section>
            {!!data.related.length && (
              <section>
                <h2>{t('settings.menu.relatedTags')}</h2>
                <div className={styles.related}>
                  {data.related.map((tag) => (
                    <Link key={tag.name} to={paths.tag(tag.name)}>
                      {tag.label}
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
