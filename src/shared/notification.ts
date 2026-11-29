export interface ForumNotification {
  id: number
  kind: string
  actor?: string | null
  actor_avatar?: string | null
  topic_id?: number | null
  topic_title?: string | null
  post_number?: number | null
  post_id?: number | null
  created_at: string
  read: boolean
  data?: { title?: string; body?: string; path?: string; conversation_id?: number; pref?: string; node?: string } | null
}

export interface NotificationsResponse {
  notifications: ForumNotification[]
  next_before?: number | null
  unread: number
}
