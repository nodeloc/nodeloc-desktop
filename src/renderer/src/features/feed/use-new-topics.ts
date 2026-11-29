import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiRequest } from '../../api/client'
import { useAuthState } from '../account/use-session'
import type { TopicListSource } from './topic-list-source'

/** Count new publications without replacing the rows someone is reading. */
export function useNewTopics(source: TopicListSource, enabled: boolean) {
  const auth = useAuthState()
  const newest = useQuery({
    queryKey: ['new-topics', auth.username ?? null, source.path, source.query],
    enabled,
    queryFn: () => apiRequest<{ topics: Array<{ id: number }> }>({
      path: source.path,
      query: source.path === '/api/v1/feed/personal' ? { limit: 30 } : { ...source.query, sort: 'fresh', limit: 30 },
      priority: 'background'
    }),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false
  })
  const [seen, setSeen] = useState<number | undefined>(undefined)
  // Personalized and pinned topics need not arrive in ID order.
  const head = newest.data?.topics.reduce((highest, topic) => Math.max(highest, topic.id), 0)
  useEffect(() => {
    if (enabled && seen === undefined && newest.data) setSeen(head ?? 0)
  }, [enabled, seen, head, newest.data])
  const result = enabled && seen !== undefined ? newest.data?.topics.filter(topic => topic.id > seen).length ?? 0 : 0
  return { count: result, acknowledge: () => setSeen(head ?? seen) }
}
