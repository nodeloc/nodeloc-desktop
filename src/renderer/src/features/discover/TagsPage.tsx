import { Hash, Search, Tags } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { EmptyState } from '../../components/EmptyState'
import { Spinner } from '../../components/Spinner'
import { Button } from '../../components/Button'
import { paths } from '../../lib/routes'
import { useRequireSignIn, useIsSignedIn } from '../account/use-session'
import { InlineRetry } from '../nodes/NodeLoadError'
import { DiscoverLayout } from './DiscoverLayout'
import { useTagCatalog, useTagFollow, useTagIndex } from './tag-catalog'
import styles from './Discover.module.css'
import tagStyles from './TagViews.module.css'

export function TagsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const requireSignIn = useRequireSignIn()
  const signedIn = useIsSignedIn()
  const [term, setTerm] = useState('')
  const [tab, setTab] = useState('all')
  const catalog = useTagCatalog()
  const index = useTagIndex()
  const toggle = useTagFollow()
  const q = term.trim().toLocaleLowerCase()
  const state = new Map(index.data?.map((row) => [row.name, row]))
  const tags = new Map(catalog.data?.tags.map((tag) => [tag.name, tag]))
  for (const row of index.data ?? []) {
    if (!tags.has(row.name))
      tags.set(row.name, { id: 0, name: row.name, label: row.label, topic_count: row.topicCount })
  }
  const rows = [...tags.values()].filter(
    (tag) =>
      (tab !== 'mine' || state.get(tag.name)?.following) &&
      (tag.name + ' ' + (tag.label ?? '')).toLocaleLowerCase().includes(q)
  )
  rows.sort((a, b) =>
    tab === 'new'
      ? b.id - a.id
      : tab === 'popular'
        ? (state.get(b.name)?.today ?? 0) - (state.get(a.name)?.today ?? 0) || b.topic_count - a.topic_count
        : b.topic_count - a.topic_count
  )
  const count = [...state.values()].filter((s) => s.following).length
  return (
    <DiscoverLayout
      icon={<Tags />}
      title={t('nav.tags')}
      subtitle={t('discover.tagsNote')}
      action={
        <label className={styles.search}>
          <Search size={15} />
          <input
            type="search"
            aria-label={t('discover.searchTags')}
            placeholder={t('discover.searchTags')}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
      }
      tabs={
        <>
          {['all', 'mine', 'popular', 'new'].map((id) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                if (id !== 'mine' || requireSignIn()) setTab(id)
              }}
            >
              {t('settings.menu.tagTabs.' + id)}
              {id === 'mine' && signedIn && index.data ? ' ' + count : ''}
            </button>
          ))}
          <small className={tagStyles.orderHint}>{t('settings.menu.tagSort.' + tab)}</small>
        </>
      }
    >
      {catalog.isPending || (tab === 'mine' && index.isPending) ? (
        <Spinner />
      ) : tab === 'mine' && index.isError ? (
        <InlineRetry error={index.error} onRetry={() => void index.refetch()} />
      ) : catalog.isError && index.isError ? (
        <InlineRetry
          error={catalog.error}
          onRetry={() => {
            void catalog.refetch()
            void index.refetch()
          }}
        />
      ) : !rows.length ? (
        <EmptyState title={t('discover.empty')} />
      ) : (
        <div className={styles.grid}>
          {rows.map((tag) => {
            const row = state.get(tag.name)
            return (
              <article key={tag.name} className={styles.card}>
                <Link to={paths.tag(tag.name)} className={tagStyles.tagLink}>
                  <span className={styles.tagIcon} style={{ color: tag.color || undefined }}>
                    <Hash size={19} />
                  </span>
                  <span>
                    <b>{tag.label || tag.name}</b>
                    <small>{t('discover.topicCount', { count: tag.topic_count })}</small>
                  </span>
                </Link>
                <Button
                  size="sm"
                  variant={row?.following ? 'secondary' : 'ghost'}
                  aria-pressed={!!row?.following}
                  disabled={toggle.isPending || (signedIn && !index.data)}
                  onClick={() => {
                    if (requireSignIn()) toggle.mutate({ name: tag.name, on: !row?.following })
                  }}
                >
                  {t(row?.following ? 'settings.menu.tagFollowing' : 'settings.menu.tagFollow')}
                </Button>
              </article>
            )
          })}
        </div>
      )}
      {signedIn && tab !== 'mine' && index.isError && (
        <InlineRetry error={index.error} onRetry={() => void index.refetch()} />
      )}
    </DiscoverLayout>
  )
}
