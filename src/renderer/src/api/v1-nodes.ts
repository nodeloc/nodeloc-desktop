import { apiRequest } from './client'
import type { Category, NodeSummary } from './types'

export interface ApiNode {
  id: number
  parent_id: number | null
  slug: string
  name: string
  color: string
  description: string | null
  logo_url?: string | null
  icon?: string | null
  topic_count: number
  post_count: number
  member_count: number
  joined: boolean
  official: boolean
  certification?: string | null
  owner_id?: number
  created_at?: string
  visibility?: string
}

export function nodeCategory(node: ApiNode): Category {
  return {
    id: node.id, name: node.name, slug: node.slug, color: node.color.replace(/^#/, ''),
    parent_category_id: node.parent_id, topic_count: node.topic_count, post_count: node.post_count,
    member_count: node.member_count, description_text: node.description, description: node.description,
    icon: node.icon, uploaded_logo: node.logo_url ? { id: node.id, url: node.logo_url } : null,
    is_joined: node.joined, community_official: node.official, community_verified: Boolean(node.certification),
    user_id: node.owner_id, created_at: node.created_at, read_restricted: node.visibility === 'members' || node.visibility === 'private'
  }
}

export function nodeSummary(category: Category): NodeSummary {
  return { ...category, member_count: category.member_count ?? 0, is_joined: category.is_joined ?? false,
    is_creator: category.is_creator ?? false, parent_category_id: category.parent_category_id ?? 0,
    url: '/n/' + encodeURIComponent(category.slug) }
}

export async function fetchCategories() {
  const { nodes } = await apiRequest<{ nodes: ApiNode[] }>({ path: '/api/v1/nodes' })
  return nodes.map(nodeCategory)
}
