import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { useAuthState } from '../account/use-session'
import type { TagIndexRow } from '@shared/site-views'
import { referenceCardKey } from '../content/reference-card-key'

export interface CatalogTag {
  id: number
  name: string
  label?: string
  topic_count: number
  color?: string | null
  group?: string | null
  node_slug?: string | null
  description?: string | null
  rules?: string | null
}
export function useTagCatalog() {
  return useQuery({
    queryKey: ['tag-catalog'],
    queryFn: () => apiRequest<{ tags: CatalogTag[] }>({ path: '/api/v1/tags', query: { limit: 500 } }),
    staleTime: 60_000
  })
}
export function useTagIndex() {
  const auth = useAuthState()
  const username = auth.status === 'signedIn' ? (auth.username ?? null) : null
  return useQuery({
    queryKey: ['tag-index', username],
    queryFn: () => window.nodeloc.siteViews.tags(username),
    retry: false,
    staleTime: 30_000
  })
}
export function useTagFollow() {
  const { username } = useAuthState()
  const client = useQueryClient()
  const describe = useErrorMessage()
  return useMutation({
    mutationFn: ({ name, on }: { name: string; on: boolean }) =>
      apiRequest<{ name: string; following: boolean }>({
        path: '/api/v1/tags/' + encodeURIComponent(name) + '/follow',
        expectedUsername: username,
        method: on ? 'PUT' : 'DELETE',
        priority: 'user'
      }),
    onSuccess: (next) => {
      void client.invalidateQueries({ queryKey: referenceCardKey(username, 'tag', next.name) })
      client.setQueryData<TagIndexRow[]>(['tag-index', username], (previous) =>
        previous?.map((tag) => (tag.name === next.name ? { ...tag, following: next.following } : tag))
      )
      void client.invalidateQueries({ queryKey: ['tag-detail', username, next.name] })
      void client.invalidateQueries({ queryKey: ['tag-index', username] })
      void client.invalidateQueries({ queryKey: ['topic-list', 'feed', 'joined'] })
    },
    onError: (e) => showToast(describe(e), 'danger')
  })
}
