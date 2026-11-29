import { useQuery } from '@tanstack/react-query'
import { accountSettingsRequest } from '../../api/account-settings'
import { useAuthState } from '../account/use-session'

interface FeedPreferences {
  home_sort?: string
  feed_view?: 'card' | 'compact' | ''
  topic_list_load?: 'auto' | 'page'
}

export function useFeedPreferences(): FeedPreferences | undefined {
  const auth = useAuthState()
  const username = auth.status === 'signedIn' ? auth.username : undefined
  return useQuery({
    queryKey: ['account-settings', username],
    enabled: !!username,
    queryFn: () => accountSettingsRequest<{ settings: FeedPreferences }>(username),
    staleTime: 30_000
  }).data?.settings
}
