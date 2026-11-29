import { useQuery } from '@tanstack/react-query'
import { fetchCategories } from './v1-nodes'
import { apiRequest } from './client'
import type { Category, MobileMetaResponse, SiteResponse } from './types'

export const SITE_QUERY_KEY = ['site'] as const

export interface CategoryIndex {
  list: Category[]
  byId: Map<number, Category>
  bySlug: Map<string, Category>
  /** Top-level sections (互联网服务, 科技与创作 …). */
  sections: Category[]
}

function indexCategories(site: SiteResponse): CategoryIndex {
  const byId = new Map<number, Category>()
  const bySlug = new Map<string, Category>()
  for (const category of site.categories) {
    byId.set(category.id, category)
    // Nodes have unique slugs site-wide; sections share the namespace.
    if (!bySlug.has(category.slug)) bySlug.set(category.slug, category)
  }
  const sections = site.categories
    .filter((category) => !category.parent_category_id)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  return { list: site.categories, byId, bySlug, sections }
}

export const siteQuery = {
  queryKey: SITE_QUERY_KEY,
  // Large and sent with no-cache headers: keep one copy for the session.
  queryFn: async (): Promise<SiteResponse> => {
    const [categories, { reasons }] = await Promise.all([
      fetchCategories(), apiRequest<{ reasons: Array<{ key: string; label: string; description: string }> }>({ path: '/api/v1/report-reasons' })
    ])
    const flags = reasons.map((r, i) => ({ id: i + 1, name_key: r.key, name: r.label, description: r.description, short_description: r.description, is_flag: true }))
    return { categories, post_action_types: flags, topic_flag_types: flags, notification_types: {}, trust_levels: {} }
  },
  staleTime: 10 * 60_000,
  gcTime: Infinity
}

export function useSite() {
  return useQuery(siteQuery)
}

export function useCategoryIndex(): CategoryIndex | undefined {
  return useQuery({ ...siteQuery, select: indexCategories }).data
}

export function useFeatures() {
  return useQuery({
    queryKey: ['mobile-meta'],
    queryFn: async () => ({ lottery: true, red_envelope: true, ...(await apiRequest<{ flags: MobileMetaResponse['features'] }>({
      path: '/api/v1/mobile/flags', query: { platform: 'windows' }, priority: 'background'
    })).flags }),
    staleTime: 30 * 60_000
  }).data
}
