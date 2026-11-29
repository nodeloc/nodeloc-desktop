import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { memberNodeQuery } from './member-nodes'
import { useAuthState, useIsSignedIn } from '../account/use-session'
import type { CustomFeedsResponse } from './types'

export const CUSTOM_FEEDS_KEY = ['custom-feeds'] as const

export function useFrequentNodes() {
  const auth = useAuthState()
  return useQuery({
    ...memberNodeQuery(auth.username),
    enabled: auth.status === 'signedIn' && !!auth.username,
    select: relations => relations.frequent.slice(0, 8)
  })
}

export function useCustomFeeds() {
  const { username } = useAuthState()
  const signedIn = useIsSignedIn()
  return useQuery({
    queryKey: CUSTOM_FEEDS_KEY,
    queryFn: async (): Promise<CustomFeedsResponse> => {
      const { feeds } = await apiRequest<{ feeds: Array<{ id: number; name: string; color: string; public: boolean; node_count: number }> }>({ path: '/api/v1/custom-feeds' })
      return { custom_feeds: feeds.map(feed => ({ ...feed, slug: String(feed.id), private: !feed.public, username: username ?? '' })) }
    },
    enabled: signedIn,
    staleTime: 5 * 60_000
  })
}
