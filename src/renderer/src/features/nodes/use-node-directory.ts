import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { siteQuery } from '../../api/site'
import { nodeCategory, nodeSummary, type ApiNode } from '../../api/v1-nodes'
import { apiRequest } from '../../api/client'
import type { NodeBrowseResponse, NodeSummary, NodesResponse } from '../../api/types'

export const SECTION_PREVIEW_COUNT = 6
const SECTION_PAGE_SIZE = 30

export function useNodesOverview(enabled = true) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['nodes', 'overview'], enabled,
    queryFn: async (): Promise<NodesResponse> => {
      const [site, { nodes }] = await Promise.all([
        queryClient.ensureQueryData(siteQuery),
        apiRequest<{ nodes: ApiNode[] }>({ path: '/api/v1/nodes/recommended', query: { limit: 50 } })
      ])
      const all = site.categories
      const candidates = nodes.length ? nodes.map(nodeCategory)
        : all.filter((category) => category.parent_category_id && !category.is_joined).sort((a, b) => (b.member_count ?? 0) - (a.member_count ?? 0))
      const recommended = candidates.map(nodeSummary)
      const grouped: NodesResponse['grouped'] = {}
      for (const category of all.filter((item) => !item.parent_category_id)) {
        const total = all.filter((item) => item.parent_category_id === category.id).length
        grouped[category.id] = { category, total_count: total, has_more: total > SECTION_PREVIEW_COUNT }
      }
      return { recommended, recommended_meta: { total: recommended.length, offset: 0, limit: recommended.length, has_more: false }, grouped }
    },
    staleTime: 10 * 60_000
  })
}

function useSectionPage(sectionId: number) {
  const queryClient = useQueryClient()
  return async (page: number, size: number): Promise<NodeBrowseResponse> => {
    const { categories } = await queryClient.ensureQueryData(siteQuery)
    const all = categories.filter((node) => node.parent_category_id === sectionId)
    return { communities: all.slice(page * size, (page + 1) * size).map(nodeSummary),
      meta: { total: all.length, page, per_page: size, has_more: (page + 1) * size < all.length } }
  }
}

export function useSectionPreview(sectionId: number, enabled: boolean) {
  const load = useSectionPage(sectionId)
  return useQuery({ queryKey: ['nodes', 'browse', sectionId, 'preview'], enabled,
    queryFn: () => load(0, SECTION_PREVIEW_COUNT), staleTime: 10 * 60_000 })
}

export function useSectionNodes(sectionId: number, enabled: boolean) {
  const load = useSectionPage(sectionId)
  return useInfiniteQuery({ queryKey: ['nodes', 'browse', sectionId], enabled, initialPageParam: 0,
    queryFn: ({ pageParam }) => load(pageParam, SECTION_PAGE_SIZE),
    getNextPageParam: (lastPage) => lastPage.meta.has_more ? lastPage.meta.page + 1 : undefined,
    staleTime: 10 * 60_000 })
}

/** Offset pages can overlap when member counts reorder the list mid-paging; keep the first copy. */
export function uniqueNodes(lists: NodeSummary[][]): NodeSummary[] {
  const seen = new Set<number>()
  const result: NodeSummary[] = []
  for (const list of lists) {
    for (const node of list) {
      if (seen.has(node.id)) continue
      seen.add(node.id)
      result.push(node)
    }
  }
  return result
}
