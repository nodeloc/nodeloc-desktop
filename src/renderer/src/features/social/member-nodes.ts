import type { QueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { siteQuery } from '../../api/site'
import { nodeSummary } from '../../api/v1-nodes'
import type { NodeListResponse } from '../../api/types'

export interface NavigationNode {
  slug: string
  name: string
  color: string
  member_count: number
}

interface NodeRelationships {
  joined: Array<NavigationNode & { role?: string; owner?: boolean }>
  frequent: NavigationNode[]
}

export function memberNodeQuery(username: string | undefined) {
  return {
    queryKey: ['node-memberships', username] as const,
    queryFn: () => apiRequest<NodeRelationships>({ path: '/api/v1/me/nodes', expectedUsername: username }),
    staleTime: 15_000
  }
}

export async function joinedNodes(client: QueryClient, username: string | undefined): Promise<NodeListResponse> {
  const [site, relations] = await Promise.all([
    client.ensureQueryData(siteQuery),
    client.fetchQuery(memberNodeQuery(username))
  ])
  const bySlug = new Map(site.categories.map(node => [node.slug, node]))
  return { communities: relations.joined.flatMap(row => {
    const node = bySlug.get(row.slug)
    return node ? [{ ...nodeSummary(node), member_count: row.member_count, is_joined: true }] : []
  }) }
}
