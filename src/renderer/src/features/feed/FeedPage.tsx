import { Bookmark, Flame, Home } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { NotFoundPage } from '../../layout/NotFoundPage'
import { FEED_FILTERS, paths, type FeedFilter } from '../../lib/routes'
import { useFeedPreferences } from './use-feed-preferences'
import { feedSource } from './topic-list-source'
import { TopicList, ComposeTopicButton } from './TopicList'
import { SavedFeedPage } from './SavedFeedPage'
import styles from './TopicList.module.css'

function periodStart(period: string): number | undefined {
  if (period === 'allTime') return undefined
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  if (period === 'week') date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  if (period === 'month') date.setDate(1)
  return date.getTime()
}

const accountHomeFilters: Record<string, FeedFilter | 'recommended'> = {
  latest: 'latest', fresh: 'new', featured: 'featured', hot: 'hot',
  rising: 'rising', for_you: 'recommended', following: 'joined'
}

const HOME_TABS = ['recommended', 'latest', 'hot', 'joined'] as const

export function FeedPage({ following = false }: { following?: boolean }): React.JSX.Element {
  const { t } = useTranslation()
  const [period, setPeriod] = useState('week')
  const { filter: param } = useParams()
  const preferredHome = useFeedPreferences()?.home_sort
  const filter = following ? 'joined' : param === 'top' ? 'rising' : param ?? (preferredHome && accountHomeFilters[preferredHome] || 'recommended')
  if (filter === 'bookmarks') return <SavedFeedPage icon={<Bookmark />} />
  if (filter !== 'recommended' && !(FEED_FILTERS as readonly string[]).includes(filter)) return <NotFoundPage />
  const hot = filter === 'hot'
  const source =
    filter === 'recommended'
      ? { key: ['feed', 'recommended'], path: '/api/v1/feed/personal' }
      : feedSource(filter as FeedFilter)
  return (
    <TopicList
      key={filter}
      source={source}
      icon={hot ? <Flame /> : <Home />}
      title={
        following
          ? t('deskFeed.follow')
          : hot
            ? t('feed.filters.hot')
            : HOME_TABS.some((item) => item === filter)
              ? t('nav.home')
              : t('feed.filters.' + filter)
      }
      subtitle={hot ? t('deskFeed.hotNote') : t('deskFeed.homeNote')}
      actions={<ComposeTopicButton />}
      publishedSince={hot ? periodStart(period) : undefined}
      defaultMode="expanded"
      emptyTitle={filter === 'unread' ? t('feed.emptyUnread') : undefined}
      nav={
        hot ? (
          <>
            {['today', 'week', 'month', 'allTime'].map((key) => (
              <button key={key} className={styles.tab} aria-pressed={period === key} onClick={() => setPeriod(key)}>
                {t('deskFeed.' + key)}
              </button>
            ))}
            <span className={styles.hint}>{t('deskFeed.sortHot')}</span>
          </>
        ) : (
          <>
            {HOME_TABS.map((tab) => (
              <Link
                key={tab}
                className={styles.tab}
                aria-current={filter === tab ? 'page' : undefined}
                to={tab === 'recommended' ? '/feed/recommended' : tab === 'joined' ? '/following' : paths.feed(tab)}
              >
                {t(
                  tab === 'recommended'
                    ? 'deskFeed.recommended'
                    : tab === 'joined'
                      ? 'deskFeed.follow'
                      : 'feed.filters.' + tab
                )}
              </Link>
            ))}
          </>
        )
      }
    />
  )
}
