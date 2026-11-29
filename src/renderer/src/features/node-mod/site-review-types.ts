export interface SiteReviewPayload {
  reason?: string | null
  reason_code?: string
  text?: string
  kind?: string
  source?: string
  mode?: string
  verdict?: string
  confidence?: number
  removal_reason?: string
  removal_kind?: string
  has_links?: boolean
  matched_words?: string[]
  reputation_penalty?: number
  reputation_refunded?: boolean
  app_id?: number
  app_slug?: string
  app_name?: string
  version_number?: number
  domains?: string[]
  allowed_domains?: string[]
  host?: string
  url?: string
  post_id?: number
  type?: string
  by?: string
  legacy?: boolean
  node_slug?: string
  level?: number
  clawed?: number
  applied_by?: string
  started_at?: string | null
  ends_at?: string | null
  until?: string | null
}

export interface SiteReviewItem {
  id: number
  kind: string
  status: string
  target_type: string
  target_id?: number | null
  target_user_id?: number | null
  target_username?: string | null
  node_slug?: string | null
  node_name?: string | null
  topic_id?: number | null
  topic_title?: string | null
  post_number?: number | null
  post_html?: string | null
  report_count?: number
  priority?: boolean
  score?: number
  reports?: Array<{ reporter: string; reason: string; reason_label?: string; note?: string | null; created_at?: string }>
  payload?: SiteReviewPayload | null
  author?: { created_at: string; tier_name: string; posts: number; deleted_posts: number; times_reported: number } | null
  risk?: {
    has_flag?: boolean
    score?: number
    level?: number
    target_level?: number
    shadow_until?: string | null
    exempt_until?: string | null
    posts_to_review?: number
    signals?: Array<{ signal: string; reason?: string; weight: number; at: string; state: string; strong: boolean; confidence?: number }>
    evidence?: Array<{ post_id: number; topic_id: number; post_number: number; title: string; excerpt?: string; source: string; reason?: string; confidence?: number; deleted: boolean; hidden: boolean }>
    context?: { device_mates: number; device_mates_suspended: number; same_ip: number; same_ip_suspended: number; penalties: number; appeals: number }
    actions?: Array<{ level: number; at: string; reverted_at: string | null; clawed?: number; until?: string | null }>
    decisions?: Array<{ decision: string; actor: string; at: string }>
  } | null
  own_action?: boolean
  post_deleted?: boolean
  post_hidden?: boolean
  resolution?: string | null
  resolved_by?: string | null
  resolved_at?: string | null
  created_at: string
  history?: Array<{ action: string; note: string; created_at: string }>
  same_kind?: Array<{ id: number; can_lift: boolean; type: string; applied_by: string; started_at: string; pending_appeal: number; reason?: string | null; ends_at?: string | null }>
}

export interface SiteReviewPageData {
  items: SiteReviewItem[]
  next_before?: number | null
  counts: Record<string, number>
  kind_counts: Record<string, number>
  reputation_penalty_max: number
  risk_failed?: boolean
}
