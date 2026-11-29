import type { BasicUser, NodeSummary } from '../../api/types'

/** Feed view shared by the desktop sidebar and the editor. */
export interface CustomFeedDetail {
  id: number
  name: string
  slug: string
  description?: string | null
  private: boolean
  show_on_profile: boolean
  color?: string | null
  /** Public site URL for this feed. */
  url?: string
  username: string
  node_count: number
  /** True for the owner. */
  can_edit: boolean
  created_at?: string
  creator?: BasicUser
  nodes?: Array<Pick<NodeSummary, 'slug' | 'name' | 'color' | 'uploaded_logo' | 'uploaded_logo_dark' | 'member_count'>>
}

export interface CustomFeedInput {
  name: string
  description: string
  private: boolean
}

/** Limits from the native custom feed service, in Unicode code points. */
export const FEED_NAME_MAX = 30
export const FEED_DESCRIPTION_MAX = 80
export const FEED_NODES_MAX = 50
