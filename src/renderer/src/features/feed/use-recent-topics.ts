import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { useAuthState } from '../account/use-session'
import type { TopicMiniItem } from './TopicMiniList'
import { useVisitedTopics } from './visited-store'

interface HistoryItem {
  state: string
  topic_id: number
  topic_title?: string
  viewed_at: string
  score?: number
  reply_count?: number
  new_replies?: number
  read_post_number?: number
  thumb_url?: string
}

interface RecentTopic extends TopicMiniItem {
  lastReadPostNumber?: number
}

export function useRecentTopics() {
  const auth = useAuthState()
  const signedIn = auth.status === 'signedIn'
  const local = useVisitedTopics(state => state.recent)
  const hidden = useVisitedTopics(state => state.hiddenRead[auth.username ?? ''])
  const clearRecent = useVisitedTopics(state => state.clearRecent)
  const history = useQuery({
    queryKey: ['recent-topics', auth.username],
    enabled: signedIn,
    staleTime: 15_000,
    queryFn: async (): Promise<RecentTopic[]> => {
      const { items } = await apiRequest<{ items: HistoryItem[] }>({
        path: '/api/v1/history', query: { kind: 'topic', limit: 10 }, priority: 'background'
      })
      return items.flatMap(item => item.state === 'ok' && item.topic_title ? [{
        id: item.topic_id, title: item.topic_title, createdAt: item.viewed_at,
        likeCount: item.score, replyCount: item.reply_count, unread: item.new_replies,
        lastReadPostNumber: item.read_post_number ?? 0, imageUrl: item.thumb_url
      }] : [])
    }
  })
  const items: readonly RecentTopic[] = signedIn
    ? (history.data ?? []).filter(item => hidden?.[item.id] === undefined || (item.lastReadPostNumber ?? 0) > hidden[item.id])
    : local.slice(0, 10)
  return {
    items,
    loading: signedIn && history.isPending,
    clear: () => clearRecent(signedIn ? auth.username : undefined, items)
  }
}
