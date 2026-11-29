import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import type { ApiTopic } from '../../api/v1-topics'
import type { ProfileTab } from '../../lib/routes'
import type { Achievement, ActivityItem, PointsEntry, ProfileResponse } from './types'

export type ActivityTab = Extract<ProfileTab, 'activity' | 'topics' | 'replies' | 'likes'>
export const userPath = (username: string): string => '/api/v1/users/' + encodeURIComponent(username)
export const userCardKey = (username: string) => ['profile', username] as const

export function useProfile(username: string) {
  return useQuery({
    queryKey: userCardKey(username),
    queryFn: () => apiRequest<ProfileResponse>({ path: userPath(username) }),
    staleTime: 60_000
  })
}

export function useUserBadges(username: string) {
  return useQuery({
    queryKey: ['profile', username, 'badges'],
    queryFn: () => apiRequest<{ achievements: Achievement[] }>({ path: userPath(username) + '/achievements/unlocked' }),
    staleTime: 5 * 60_000
  })
}

interface ActivityPage {
  items: ActivityItem[]
  next?: string | number | null
  private?: boolean
}

async function fetchActivity(username: string, tab: ActivityTab, cursor: string | number): Promise<ActivityPage> {
  const base = userPath(username)
  if (tab === 'topics') {
    const page = await apiRequest<{ topics: ApiTopic[]; next_cursor?: string }>({
      path: base + '/topics', query: { cursor: cursor || undefined }
    })
    return { next: page.next_cursor, items: page.topics.map(topic => ({
      topic_id: topic.id, post_number: 1, topic_title: topic.title, excerpt: topic.excerpt ?? '',
      node_slug: topic.node_slug, node_name: topic.node_name, created_at: topic.created_at
    })) }
  }
  if (tab === 'replies') {
    const page = await apiRequest<{ posts: ActivityItem[]; next_cursor?: string }>({
      path: base + '/posts', query: { cursor: cursor || undefined }
    })
    return { items: page.posts.filter(post => post.post_number > 1), next: page.next_cursor }
  }
  const page = await apiRequest<{ items: ActivityItem[]; next_offset?: number; private?: boolean }>({
    path: base + (tab === 'likes' ? '/voted' : '/activity'), query: { offset: cursor }
  })
  return { items: page.items, next: page.next_offset, private: page.private }
}

export function useUserActions(username: string, tab: ActivityTab) {
  const query = useInfiniteQuery({
    queryKey: ['profile', username, 'actions', tab],
    initialPageParam: 0 as string | number,
    queryFn: ({ pageParam }) => fetchActivity(username, tab, pageParam),
    getNextPageParam: (lastPage) => lastPage.next || undefined
  })
  const unique = new Map<string, ActivityItem>()
  for (const page of query.data?.pages ?? []) {
    for (const item of page.items) unique.set(`${item.topic_id}:${item.post_number}`, item)
  }
  return { ...query, actions: [...unique.values()], private: query.data?.pages[0]?.private }
}

export function usePointsHistory(username: string) {
  const query = useInfiniteQuery({
    queryKey: ['profile', username, 'points'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => apiRequest<{ entries: PointsEntry[]; next_before?: number }>({
      path: '/api/v1/points/history', query: { before: pageParam || undefined }
    }),
    getNextPageParam: (lastPage) => lastPage.next_before || undefined
  })
  return { ...query, entries: query.data?.pages.flatMap(page => page.entries) ?? [] }
}
