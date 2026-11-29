/** View models for the channel list and conversation timeline. */

export interface ChatUser {
  id: number
  username: string
  name?: string | null
  avatar_template: string
}

export interface ChatMembership {
  following?: boolean
  muted?: boolean
  starred?: boolean
  last_read_message_id?: number | null
  notification_level?: string | number
}

export interface ChatLastMessage {
  id: number
  message?: string
  excerpt?: string
  created_at: string
  user?: ChatUser
}

export interface ChatChannelTracking {
  unread_count: number
  mention_count: number
  watched_threads_unread_count?: number
}

export interface ChatChannel {
  peer?: string
  staffOnly?: boolean
  sourceName?: string
  sourceDescription?: string
  groupOwner?: boolean
  id: number
  title: string
  slug?: string
  description?: string | null
  chatable_type: 'Category' | 'DirectMessage' | string
  chatable?: {
    id?: number
    name?: string | null
    color?: string | null
    group?: boolean
    users?: ChatUser[]
  }
  last_message?: ChatLastMessage | null
  current_user_membership?: ChatMembership | null
  meta?: {
    message_bus_last_ids?: {
      channel_message_bus_last_id?: number
      new_messages?: number
      new_mentions?: number
      kick?: number
    }
    can_join_chat_channel?: boolean
  }
  threading_enabled?: boolean
  memberships_count?: number
  icon_upload_url?: string | null
  emoji?: string | null
  status?: string
  /** Merged in from the response's `tracking.channel_tracking`. */
  tracking: ChatChannelTracking
}

export interface ChatChannelsData {
  publicChannels: ChatChannel[]
  directChannels: ChatChannel[]
  unreadTotal: number
}

export interface ChatUpload {
  id: number
  url: string
  original_filename?: string
  width?: number | null
  height?: number | null
  thumbnail?: { url: string; width?: number; height?: number } | null
  extension?: string
  filesize?: number
  human_filesize?: string
  short_url?: string
}

export interface ChatReaction {
  emoji: string
  count: number
  reacted: boolean
  users?: Array<{ id?: number; username: string }>
}

export interface ChatThreadPreview {
  last_reply_created_at?: string | null
  last_reply_excerpt?: string | null
  last_reply_id?: number | null
  reply_count: number
  participant_count?: number
  participant_users?: ChatUser[]
  last_reply_user?: ChatUser | null
}

export interface ChatSystemEvent { type: string; users?: Array<{ username: string; me?: boolean }>; name?: string }
export interface ChatMessage {
  event?: ChatSystemEvent
  from_me?: boolean
  id: number
  message: string
  cooked: string
  excerpt?: string
  created_at: string
  edited?: boolean
  deleted_at?: string | null
  deleted_by_id?: number | null
  thread_id?: number | null
  in_reply_to?: {
    id: number
    cooked?: string
    excerpt?: string
    user?: ChatUser
  } | null
  user: ChatUser
  uploads?: ChatUpload[]
  reactions?: ChatReaction[]
  mentioned_users?: ChatUser[]
  available_flags?: string[]
  chat_channel_id: number
  thread?: { id: number; preview?: ChatThreadPreview | null } | null
}

/** A message as the timeline holds it: optimistic sends carry their staged id until confirmed. */
export interface TimelineMessage extends ChatMessage {
  staged_id?: string
  send_state?: 'sending' | 'failed'
}

export interface MessagesResponse {
  messages: ChatMessage[]
  meta?: {
    last_read_id?: number
    target_message_id?: number | null
    can_load_more_past?: boolean
    can_load_more_future?: boolean
  }
}

export interface SendMessageResponse {
  message: ChatMessage
}

export interface UserSearchResult {
  id?: number
  username: string
  name?: string | null
  avatar_template: string
}
