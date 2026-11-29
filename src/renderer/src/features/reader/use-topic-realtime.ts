import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import type { TopicView } from '../../api/types'

/** v1 sends personal notifications over SSE. An open reader checks for newer floors separately. */
export function useTopicRealtime(topic: TopicView | undefined): { newReplies: number; acknowledge: () => void } {
  const queryClient = useQueryClient()
  const floor = topic?.highest_post_number ?? 0
  const latest = useQuery({
    queryKey: ['topic-new-replies', topic?.id, floor],
    enabled: Boolean(topic && floor > 0),
    queryFn: () => apiRequest<{ topic: { highest_post_number: number } }>({
      path: '/api/v1/topics/' + topic!.id, query: { after: floor, limit: 1 }, priority: 'background'
    }),
    staleTime: 30000, refetchInterval: 30000, refetchIntervalInBackground: false
  })
  return {
    newReplies: Math.max(0, (latest.data?.topic.highest_post_number ?? floor) - floor),
    acknowledge: () => { if (topic) void queryClient.invalidateQueries({ queryKey: ['topic', topic.id] }) }
  }
}
