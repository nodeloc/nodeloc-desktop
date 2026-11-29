export interface ProfileUser {
  id: number
  username: string
  name: string | null
  title: string | null
  role: string
  trust_level?: number
  achievements_unlocked?: number
  achievements_total?: number
  tier_name?: string
  created_at: string
  avatar_url: string | null
  cover_url: string | null
  bio_html: string | null
  follower_count: number
  following_count: number
  viewer_following: boolean
  viewer_blocked: boolean
  can_message: boolean
  show_upvotes: boolean
  owned_nodes: Array<{ slug: string; name: string }>
}

export interface ProfileResponse {
  user: ProfileUser
  stats: { topic_count: number; post_count: number; votes_received?: number; days_visited: number }
}

export interface ActivityItem {
  topic_id: number
  post_number: number
  topic_title: string
  node_slug: string
  node_name?: string
  author?: string
  excerpt?: string
  adult?: boolean
  created_at: string
}

export interface Achievement {
  key: string
  name: string
  description: string
  tier: number
  tier_name: string
  times: number
}

export interface PointsEntry {
  id: number
  kind: string
  amount: number
  memo: string | null
  ref: { label: string } | null
  created_at: string
}
