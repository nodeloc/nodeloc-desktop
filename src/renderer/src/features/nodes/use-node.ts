import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { siteQuery } from '../../api/site'
import { nodeCategory, type ApiNode } from '../../api/v1-nodes'
import type { NodeResponse } from './types'
import { useAuthState } from '../account/use-session'
import { memberNodeQuery } from '../social/member-nodes'

interface ApiDetail {
  online_count?: number
  node: ApiNode
  topic_template: string
  rules: Array<{ title: string; description: string }>
  moderators: Array<{ username: string; avatar_url?: string; role: string }>
  posting: { min_tags: number; tag_options?: string[] }
  permissions: { create_topic: boolean; moderate: boolean }
  banner_url?: string
  logo_dark_url?: string
  banner_dark_url?: string
}

export function useNode(slug: string) {
  const queryClient = useQueryClient()
  const auth = useAuthState()
  return useQuery({
    queryKey: ['node', slug], enabled: Boolean(slug),
    queryFn: async (): Promise<NodeResponse> => {
      const [detail, site, mine] = await Promise.all([
        apiRequest<ApiDetail>({ path: '/api/v1/nodes/' + encodeURIComponent(slug) }),
        queryClient.ensureQueryData(siteQuery),
        auth.status === 'signedIn' ? apiRequest<{ joined: { slug: string; notification_level: string; owner?: boolean }[]; muted: string[] }>({ path: '/api/v1/me/nodes', expectedUsername: auth.username }) : undefined
      ])
      if (auth.status === 'signedIn') void queryClient.invalidateQueries({ queryKey: memberNodeQuery(auth.username).queryKey })
      const member = mine?.joined.find((n) => n.slug === slug)
      const level = mine?.muted.includes(slug) ? 'muted' : member?.notification_level
      const image = (url?: string) => url ? { id: detail.node.id, url } : null
      return { category: { ...nodeCategory(detail.node), topicTags: detail.posting.tag_options ?? [], online_count: detail.online_count, community_rules: detail.rules,
        can_edit_community: detail.permissions.moderate, is_creator: member?.owner,
        permission: detail.permissions.create_topic ? 1 : 0, topic_template: detail.topic_template,
        minimum_required_tags: detail.posting.min_tags, uploaded_logo_dark: image(detail.logo_dark_url),
        uploaded_background: image(detail.banner_url), uploaded_background_dark: image(detail.banner_dark_url),
        owner_username: detail.moderators.find((m) => m.role === 'owner')?.username,
        moderators: detail.moderators.map((m) => ({ id: 0, username: m.username, avatar_template: m.avatar_url ?? '' })),
        notification_level: level === 'muted' ? 0 : level === 'watching' ? 3 : level === 'tracking' ? 2 : 1
      }, parent_category: site.categories.find((category) => category.id === detail.node.parent_id) ?? null }
    }, staleTime: 5 * 60_000
  })
}

export function nodeListPath({ category }: NodeResponse): string | null {
  return category.parent_category_id ? category.slug : null
}
