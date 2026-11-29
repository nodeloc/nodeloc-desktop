import { mentionCandidates } from '../composer/candidates'
import { apiRequest } from '../../api/client'
import { htmlToText, isImageUpload } from './chat-text'
import type { ChatChannel, ChatChannelsData, ChatMessage, ChatSystemEvent, ChatUpload, MessagesResponse, SendMessageResponse, UserSearchResult } from './types'

export const CHANNELS_KEY = ['chat', 'channels'] as const
export const PAGE_SIZE = 50

interface Conversation {
  id: number
  name?: string
  slug?: string
  source_name?: string
  source_description?: string
  description?: string
  member_count?: number
  members?: string[]
  owner_me?: boolean
  staff_only?: boolean
  joined?: boolean
  unread_count: number
  mention_count?: number
  last_message_at: string
  excerpt?: string
  muted: boolean
}
export interface Direct extends Conversation {
  with: string
  avatar?: string | null
}
export interface DirectCursor { before: string; before_id: number }
export function fetchDirects(cursor?: DirectCursor) {
  return apiRequest<{ conversations: Direct[]; next?: DirectCursor | null }>({
    path: '/api/v1/messages', query: { before: cursor?.before, before_id: cursor?.before_id, limit: PAGE_SIZE }
  })
}

export function directChannel(username: string, item?: Direct): ChatChannel {
  return {
    ...channel(item ?? { id: 0, name: username, unread_count: 0, muted: false, last_message_at: '' }),
    peer: username, title: username, chatable_type: 'DirectMessage',
    chatable: { users: [{ id: 0, username, avatar_template: item?.avatar ?? '' }] }
  }
}

function channel(item: Conversation): ChatChannel {
  return {
    id: item.id, title: item.name || item.members?.join(', ') || item.slug || String(item.id), slug: item.slug,
    sourceName: item.source_name, sourceDescription: item.source_description, staffOnly: item.staff_only, groupOwner: item.owner_me,
    description: item.description, chatable_type: item.members ? 'Group' : 'Category',
    memberships_count: item.member_count,
    tracking: { unread_count: item.unread_count, mention_count: item.mention_count ?? 0 },
    current_user_membership: { muted: item.muted, following: item.joined ?? true },
    last_message: item.last_message_at ? { id: 0, created_at: item.last_message_at, excerpt: item.excerpt } : null
  }
}

export async function fetchChannels(): Promise<ChatChannelsData> {
  const overview = await apiRequest<{ channels: Conversation[]; groups: Conversation[]; directs: Direct[]; unread_count: number }>({ path: '/api/v1/chat' })
  return {
    publicChannels: (overview.channels ?? []).map(channel),
    directChannels: [...(overview.directs ?? []).map(item => directChannel(item.with, item)), ...(overview.groups ?? []).map(channel)],
    unreadTotal: overview.unread_count
  }
}

interface WireMessage {
  event?: ChatSystemEvent
  id: number
  from_me: boolean
  sender: string
  avatar?: string | null
  html: string
  created_at: string
  deleted?: boolean
  reply?: { id: number; sender: string; excerpt: string }
}
interface Page {
  messages: WireMessage[]
  next_before?: number
  conversation_id?: number
  last_read_id?: number
  unread_count?: number
}
function adapt(message: WireMessage, channelId: number): ChatMessage {
  return {
    event: message.event, id: message.id, chat_channel_id: channelId, from_me: message.from_me,
    user: { id: 0, username: message.sender, avatar_template: message.avatar ?? '' },
    message: htmlToText(message.html), cooked: message.html, created_at: message.created_at,
    deleted_at: message.deleted ? message.created_at : null,
    in_reply_to: message.reply && {
      id: message.reply.id, excerpt: message.reply.excerpt, user: { id: 0, username: message.reply.sender, avatar_template: '' }
    }
  }
}
function messagesPath(channelId: number, peer?: string): string {
  return peer ? '/api/v1/messages/' + encodeURIComponent(peer) : '/api/v1/chat/channels/' + channelId + '/messages'
}

export interface MessagesQuery { direction?: 'past' | 'future'; targetMessageId?: number }
export async function fetchMessages(channelId: number, peer?: string, query: MessagesQuery = {}): Promise<MessagesResponse> {
  const target = query.targetMessageId
  const around = target !== undefined && !query.direction
  const page = await apiRequest<Page>({
    path: messagesPath(channelId, peer),
    query: { limit: PAGE_SIZE, read: 0, before: query.direction === 'past' ? target : undefined,
      after: around ? Math.max(0, target - 1) : query.direction === 'future' ? target : undefined }, priority: 'user'
  })
  return {
    messages: page.messages.map(item => adapt(item, page.conversation_id ?? channelId)),
    meta: { can_load_more_past: around || Boolean(page.next_before), can_load_more_future: (around || query.direction === 'future') && page.messages.length >= PAGE_SIZE,
      last_read_id: page.unread_count === 0 ? undefined : page.last_read_id }
  }
}

export interface SendInput { message: string; uploads: ChatUpload[]; inReplyToId?: number }
export async function sendMessage(channelId: number, peer: string | undefined, input: SendInput): Promise<SendMessageResponse> {
  const attachments = input.uploads.map(upload => {
    const name = (upload.original_filename || 'file').replace(/[\[\]\\]/g, '\\$&')
    return (isImageUpload(upload) ? '!' : '') + '[' + name + '](<' + upload.url.replace(/>/g, '%3E') + '>)'
  })
  const raw = [input.message, ...attachments].filter(Boolean).join('\n\n')
  const result = await apiRequest<{ message: WireMessage }>({
    method: 'POST', path: messagesPath(channelId, peer), json: { raw, reply_to: input.inReplyToId }, priority: 'user'
  })
  return { message: adapt(result.message, channelId) }
}

export function deleteMessage(messageId: number): Promise<unknown> {
  return apiRequest({ method: 'DELETE', path: '/api/v1/chat/messages/' + messageId, priority: 'user' })
}

export function markChannelRead(channelId: number, messageId: number): Promise<unknown> {
  return apiRequest({ method: 'PUT', path: '/api/v1/chat/conversations/' + channelId + '/read', json: { message_id: messageId }, priority: 'background' })
}

export async function createGroup(usernames: string[]): Promise<number> {
  const result = await apiRequest<{ group: { id: number } }>({ method: 'POST', path: '/api/v1/chat/groups', json: { usernames }, priority: 'user' })
  return result.group.id
}

export async function searchUsers(term: string): Promise<UserSearchResult[]> {
  return (await mentionCandidates(term.replace(/^@/, ''))).users
}
