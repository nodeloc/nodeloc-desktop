import { Rss } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './TopicList.module.css'
import { useCustomFeedDetail } from '../custom-feeds/use-custom-feeds'
import { InlineRetry } from '../nodes/NodeLoadError'
import { Spinner } from '../../components/Spinner'
import { NotFoundPage } from '../../layout/NotFoundPage'
import { useParams } from 'react-router'
import { CustomFeedActions } from '../custom-feeds/CustomFeedActions'
import { customFeedSource } from './topic-list-source'
import { TopicList } from './TopicList'

export function CustomFeedPage(): React.JSX.Element {
  const { username = '', slug = '' } = useParams()
  const detail = useCustomFeedDetail(username, slug)
  const { t } = useTranslation()
  const [sort, setSort] = useState('new')
  const base = customFeedSource(slug)
  const slugs = detail.data?.nodes?.map(node => node.slug) ?? []
  const source = sort === 'fresh'
    ? { ...base, key: [...base.key, sort, slugs], newestInNodes: slugs }
    : { ...base, key: [...base.key, sort], query: { sort } }
  if (!/^[1-9]\d*$/.test(slug)) return <NotFoundPage />

  if (sort === 'fresh' && detail.isPending) return <Spinner />
  if (sort === 'fresh' && detail.isError) return <InlineRetry error={detail.error} onRetry={() => void detail.refetch()} />

  return (
    <TopicList
      key={slug}
      source={source}
      subtitle={t('deskFeed.custom')}
      defaultMode="expanded"
      nav={
        <>
          {[
            ['new', 'deskFeed.replySort'],
            ['fresh', 'customFeeds.newest'],
            ['hot', 'feed.filters.hot']
          ].map(([key, label]) => (
            <button key={key} className={styles.tab} aria-pressed={sort === key} onClick={() => setSort(key)}>
              {t(label)}
            </button>
          ))}
        </>
      }
      actions={<CustomFeedActions username={detail.data?.username ?? username} slug={slug} />}
      title={
        <>
          <Rss />
          {detail.data?.name ?? slug}
        </>
      }
    />
  )
}
