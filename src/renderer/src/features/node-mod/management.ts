import type { ApiRequest } from '@shared/api'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { SITE_QUERY_KEY } from '../../api/site'
import { useAuthState } from '../account/use-session'

export interface NodeSettings {
  name: string
  description: string
  color: string
  topic_policy: string
  reply_policy: string
  visibility: string
}
export interface Rule { title: string; description?: string }
export interface Management {
  role: string
  can_edit: boolean
  node: NodeSettings & {
    tag_options: string[] | null
    min_tags: number
    tags_restricted: boolean
    slow_mode_seconds: number
    topic_template: string
    topic_count: number
    member_count: number
    post_count: number
  }
  rules: Rule[]
}
export const nodeBase = (slug: string) => '/api/v1/nodes/' + encodeURIComponent(slug)
export const managementKey = (slug: string) => ['node-management', slug] as const

export function useNodeAction(slug: string) {
  const client = useQueryClient()
  const auth = useAuthState()
  return useMutation({
    mutationFn: (request: Pick<ApiRequest, 'method' | 'path' | 'json'>) => apiRequest({
      ...request, path: nodeBase(slug) + request.path, expectedUsername: auth.username, priority: 'user'
    }),
    onSuccess: async (_data, request) => {
      const refresh = [client.invalidateQueries({ queryKey: managementKey(slug) })]
      if (['', '/rules', '/tag-policy'].includes(request.path) || request.path.startsWith('/moderators/')) {
        refresh.push(client.invalidateQueries({ queryKey: ['node', slug] }))
      }
      if (request.path === '') refresh.push(client.invalidateQueries({ queryKey: SITE_QUERY_KEY }))
      if (request.path === '/tag-policy') refresh.push(client.invalidateQueries({ queryKey: ['node-tags', slug] }))
      await Promise.all(refresh)
    }
  })
}
