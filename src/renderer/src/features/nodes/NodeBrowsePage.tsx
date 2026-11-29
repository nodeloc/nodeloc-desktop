import { useQuery } from '@tanstack/react-query'
import { Compass, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CreateNodeButton } from './CreateNodeDialog'
import { useSite } from '../../api/site'
import { nodeSummary } from '../../api/v1-nodes'
import { Button } from '../../components/Button'
import { useCurrentUser, useAuthState } from '../account/use-session'
import { memberNodeQuery } from '../social/member-nodes'
import { useJoinedNodes } from '../social/use-joined-nodes'
import { NodeCard, NodeCardSkeletons, NodeGrid } from './NodeCard'
import { NodeLoadError } from './NodeLoadError'
import { useNodesOverview } from './use-node-directory'
import styles from '../feed/TopicList.module.css'
import browse from './NodeBrowse.module.css'

export function NodeBrowsePage() {
  const { t } = useTranslation()
  const site = useSite()
  const overview = useNodesOverview()
  const joined = useJoinedNodes()
  const user = useCurrentUser()
  const auth = useAuthState()
  const signedIn = auth.status === 'signedIn'
  const relations = useQuery({
    ...memberNodeQuery(auth.username),
    enabled: signedIn && !!auth.username
  })
  const [filter, setFilter] = useState('recommended')
  const [section, setSection] = useState('')
  const [q, setQ] = useState('')
  const [visible, setVisible] = useState(48)
  const categories = site.data?.categories ?? []
  const groups = categories.filter((node) => !node.parent_category_id)
  const nodes = categories.filter((node) => node.parent_category_id)
  const managed = new Set(
    relations.data?.joined.filter((node) => node.owner || node.role === 'owner' || node.role === 'moderator').map((node) => node.slug)
  )
  const chosen =
    filter === 'joined'
      ? (joined.data?.communities ?? [])
      : filter === 'managed'
        ? nodes.filter((node) => managed.has(node.slug) || (user && node.user_id === user.id)).map(nodeSummary)
        : filter === 'recommended' && !q && !section
          ? (overview.data?.recommended ?? [])
          : (filter === 'newSort'
              ? nodes.sort((a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''))
              : nodes.sort((a, b) => (b.member_count ?? 0) - (a.member_count ?? 0))
            ).map(nodeSummary)
  const search = q.trim().toLocaleLowerCase()
  const results = chosen.filter(
    (node) =>
      (!section || String(node.parent_category_id) === section) &&
      (!search || (node.slug + ' ' + node.name + ' ' + (node.description ?? '')).toLocaleLowerCase().includes(search))
  )
  const filters = ['recommended', ...(signedIn ? ['joined', 'managed'] : []), 'newSort', 'byMembers']
  const counts: Record<string, number | undefined> = {
    joined: relations.data?.joined.length, managed: relations.data ? managed.size : undefined
  }
  const currentQuery = filter === 'recommended' && !q && !section ? overview : filter === 'joined' ? joined : site
  return (
    <section className={styles.page}>
      <header className={styles.toolbar}>
        <h1 className={styles.title}>
          <Compass />
          {t('deskFeed.directory')}
        </h1>
        <span className={styles.subtitle}>{t('deskFeed.nodeNote')}</span>
        <div className={styles.actions}>
          <input
            type="search"
            aria-label={t('deskFeed.searchNodes')}
            placeholder={t('deskFeed.searchNodes')}
            className={styles.search}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setVisible(48)
            }}
          />
          <CreateNodeButton className={styles.compose}>
            <Plus />
            {t('deskFeed.createNode')}
          </CreateNodeButton>
        </div>
      </header>
      <div className={styles.nav}>
        {filters.map((key) => (
          <button
            key={key}
            className={styles.tab}
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(key)
              setVisible(48)
            }}
          >
            {t('deskFeed.' + key)} {counts[key]}
          </button>
        ))}
        <div className={browse.groups} role="group" aria-label={t('deskFeed.nodeGroup')}>
          {[{ id: '', name: t('deskFeed.all') }, ...groups].map(group =>
            <button type="button" key={group.id} aria-pressed={section === String(group.id)}
              onClick={() => { setSection(String(group.id)); setVisible(48) }}>{group.name}</button>)}
        </div>
      </div>
      <div className={browse.scroller}>
        <div className={browse.directory}>
          {currentQuery.isPending ? (
            <NodeCardSkeletons count={8} />
          ) : currentQuery.isError ? (
            <NodeLoadError error={currentQuery.error} onRetry={() => void currentQuery.refetch()} />
          ) : (
            <>
              <NodeGrid>
                {results.slice(0, visible).map((node) => (
                  <NodeCard
                    key={node.id}
                    node={node}
                    group={groups.find((g) => g.id === node.parent_category_id)?.name}
                  />
                ))}
              </NodeGrid>
              {!results.length && <p className={browse.muted}>{t('deskFeed.noResults')}</p>}
              {results.length > visible && (
                <div className={browse.footer}>
                  <Button onClick={() => setVisible((n) => n + 48)}>{t('nodes.loadMore')}</Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
