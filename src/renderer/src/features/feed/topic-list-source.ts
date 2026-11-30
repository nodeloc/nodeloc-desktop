import type { QueryValue } from '@shared/api'
import type { FeedFilter, NodeView } from '../../lib/routes'

/** Where a topic list comes from. `key` identifies the list in the query cache. */
export interface TopicListSource {
  key: readonly unknown[]
  path: string
  newestInNodes?: readonly string[]
  unansweredOnly?: boolean
  query?: Record<string, QueryValue>
}

export const TOP_PERIODS = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'all'] as const
export type TopPeriod = (typeof TOP_PERIODS)[number]

export function feedSource(filter: FeedFilter): TopicListSource {
  if (filter === 'bookmarks') return { key: ['feed', filter], path: '/api/v1/saved' }
  if (filter === 'unanswered') {
    return { key: ['feed', filter], path: '/api/v1/topics', query: { sort: 'fresh', limit: 50 }, unansweredOnly: true }
  }
  return { key: ['feed', filter], path: '/api/v1/topics', query: sortQuery(filter) }
}

function sortQuery(filter: FeedFilter | NodeView): Record<string, QueryValue> {
  if (filter === 'featured') return { featured: 1 }
  if (filter === 'joined') return { joined: 1 }
  if (filter === 'new') return { sort: 'fresh' }
  if (filter === 'rising') return { sort: 'rising' }
  if (filter === 'hot') return { sort: 'hot' }
  return {}
}

export function categorySource(slug: string, view: NodeView): TopicListSource {
  return { key: ['category', slug, view], path: '/api/v1/topics', query: { node: slug, ...sortQuery(view) } }
}

export function tagSource(slug: string): TopicListSource {
  return { key: ['tag', slug], path: '/api/v1/topics', query: { tag: slug } }
}

export function customFeedSource(id: string): TopicListSource {
  return { key: ['custom-feed', id], path: '/api/v1/custom-feeds/' + encodeURIComponent(id) + '/topics' }
}
