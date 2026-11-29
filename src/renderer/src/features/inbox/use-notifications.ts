import type { NotificationCounts } from '@shared/bridge'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { apiRequest } from '../../api/client'
import { fetchDirects, type DirectCursor } from '../chat/chat-api'
import { useIsSignedIn } from '../account/use-session'
import type { NotificationItem, NotificationsResponse } from './types'

const PAGE_SIZE = 50
export const NOTIFICATIONS_KEY = ['notifications'] as const
export const COUNTS_KEY = ['notification-counts'] as const
export const MESSAGES_KEY = ['private-messages'] as const

export const NOTIFICATION_FILTERS = ['all', 'mention', 'reply', 'vote', 'follow', 'system', 'unread'] as const
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number]

// The desktop tabs combine kinds which v1 exposes in separate notification filters.
export function matchesNotificationTab(item: NotificationItem, filter: NotificationFilter): boolean {
  const pref = item.data?.pref
  const node = item.kind === 'node_topic' || item.kind === 'node_hot_topic' ||
    (item.kind === 'moderation' && Boolean(item.data?.node)) ||
    (item.kind === 'system' && (pref === 'node_announce' || pref === 'mod'))
  const saved = item.kind === 'vote' || (item.kind === 'system' && (pref === 'vote' || pref === 'bookmark'))
  if (filter === 'follow') return node
  if (filter === 'vote') return saved
  if (filter === 'system') return (item.kind === 'system' || item.kind === 'moderation') && !node && !saved
  return true
}

export function useNotifications(filter: NotificationFilter, onlyUnread: boolean) {
  const combined = filter === 'follow' || filter === 'vote' || filter === 'system'
  const apiFilter = combined || filter === 'all' ? (onlyUnread ? 'unread' : 'all') : filter
  const signedIn = useIsSignedIn()
  const query = useInfiniteQuery({
    queryKey: [...NOTIFICATIONS_KEY, apiFilter],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      apiRequest<NotificationsResponse>({
        path: '/api/v1/notifications',
        query: { before: pageParam, limit: PAGE_SIZE, filter: apiFilter === 'all' ? undefined : apiFilter },
        priority: 'user'
      }),
    getNextPageParam: (lastPage) => lastPage.next_before ?? undefined,
    enabled: signedIn
  })

  const items = useMemo(() => {
    const seen = new Set<number>()
    const result: NotificationItem[] = []
    for (const page of query.data?.pages ?? []) {
      for (const item of page.notifications) {
        if (seen.has(item.id) || (onlyUnread && item.read) || !matchesNotificationTab(item, filter)) continue
        seen.add(item.id)
        result.push(item)
      }
    }
    return result
  }, [query.data, filter, onlyUnread])

  return { ...query, items }
}

/** Refresh an open inbox when the v1 stream updates its unread count. */
export function useNotificationCounts(): NotificationCounts | null {
  const signedIn = useIsSignedIn()
  const queryClient = useQueryClient()
  const counts = useQuery({
    queryKey: COUNTS_KEY,
    queryFn: () => window.nodeloc.notifications.getCounts(),
    enabled: signedIn,
    staleTime: Infinity
  })

  useEffect(
    () =>
      window.nodeloc.events.onNotificationCounts((next) => {
        const previous = queryClient.getQueryData(COUNTS_KEY)
        queryClient.setQueryData(COUNTS_KEY, next)
        if (JSON.stringify(previous) !== JSON.stringify(next)) {
          void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
          void queryClient.invalidateQueries({ queryKey: MESSAGES_KEY })
        }
      }),
    [queryClient]
  )

  return signedIn ? (counts.data ?? null) : null
}

export function usePrivateMessages() {
  const signedIn = useIsSignedIn()
  return useInfiniteQuery({
    queryKey: MESSAGES_KEY,
    initialPageParam: undefined as DirectCursor | undefined,
    queryFn: ({ pageParam }) => fetchDirects(pageParam),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: signedIn
  })
}
