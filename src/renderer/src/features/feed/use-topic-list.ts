import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { apiRequest } from '../../api/client'
import { useCategoryIndex } from '../../api/site'
import type { BasicUser, TopicListItem } from '../../api/types'
import { topicAuthor, topicItem, type ApiTopic } from '../../api/v1-topics'
import { newestFeedPage, type NodeBatch } from './custom-feed-newest'
import type { TopicListSource } from './topic-list-source'

type Position = { cursor?: string; offset?: number; streams?: NodeBatch[] }
interface TopicPage { streams?: NodeBatch[]; topics: Array<ApiTopic & Pick<TopicListItem, 'bookmark'>>; next_cursor?: string | null; next_offset?: number | null }
interface SavedItem { id: number; post_id: number; post_number: number; topic_id: number; topic_title: string; excerpt: string; author: string; created_at: string; node_slug: string; alive: boolean; reachable: boolean }

async function fetchUnansweredPage(source: TopicListSource, position: Position, signal: AbortSignal): Promise<TopicPage> {
  // The API pages all topics. Skip batches without matches before advancing the visible pager.
  let cursor = position.cursor
  for (;;) {
    signal.throwIfAborted()
    const page = await apiRequest<TopicPage>({ path: source.path, query: { ...source.query, cursor } })
    const topics = page.topics.filter((topic) => topic.reply_count === 0)
    const next = page.next_cursor && page.next_cursor !== cursor ? page.next_cursor : null
    if (topics.length > 0 || !next) return { topics, next_cursor: next }
    cursor = next
  }
}

async function fetchPage(source: TopicListSource, position: Position): Promise<TopicPage> {
  if (source.newestInNodes) return newestFeedPage(source.newestInNodes, position.streams)
  const query = { ...source.query, cursor: position.cursor, offset: position.offset }
  if (source.path === '/api/v1/saved') {
    const page = await apiRequest<{ bookmarks: SavedItem[]; next_offset: number | null }>({ path: source.path, query })
    return { next_offset: page.next_offset, topics: page.bookmarks.filter((item) => item.alive && item.reachable).map((item) => ({
      id: item.topic_id, title: item.topic_title, excerpt: item.excerpt, author: item.author, created_at: item.created_at, node_slug: item.node_slug,
      first_post_id: item.post_id, bookmark: { id: item.id, postNumber: item.post_number, author: item.author }
    })) }
  }
  return apiRequest<TopicPage>({ path: source.path, query })
}

export function useTopicList(source: TopicListSource, pageIndex?: number) {
  const index = useCategoryIndex()
  const query = useInfiniteQuery({
    queryKey: ['topic-list', ...source.key],
    initialPageParam: {} as Position,
    queryFn: (context) => source.unansweredOnly
      ? fetchUnansweredPage(source, context.pageParam, context.signal)
      : fetchPage(source, context.pageParam),
    getNextPageParam: (last): Position | undefined => last.streams ? { streams: last.streams } : last.next_cursor ? { cursor: last.next_cursor }
      : last.next_offset != null ? { offset: last.next_offset } : undefined
  })

  const merged = useMemo(() => {
    const topics: TopicListItem[] = []
    const seen = new Set<number>()
    const users = new Map<number, BasicUser>()
    const pages = query.data?.pages ?? []
    for (const page of pageIndex === undefined ? pages : pages.slice(pageIndex, pageIndex + 1)) {
      for (const item of page.topics) {
        const key = item.bookmark?.id ?? item.id
        if (seen.has(key) || (source.key[0] === 'feed' && source.key[1] === 'unread' && !item.unread_count)) continue
        seen.add(key)
        topics.push({ ...topicItem(item, index), bookmark: item.bookmark })
        const author = topicAuthor(item)
        if (author) users.set(author.id, author)
      }
    }
    return { topics, users, topTags: [] }
  }, [pageIndex, query.data, source.key, index])
  return { ...query, ...merged }
}
