import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useRealtime } from '../../lib/realtime'
import { useIsSignedIn } from '../account/use-session'
import { CHANNELS_KEY, fetchChannels } from './chat-api'
import { priorityUnread } from './chat-text'
import type { ChatChannel, ChatChannelsData } from './types'

export function useChatChannels() {
  const signedIn = useIsSignedIn()
  return useQuery({ queryKey: CHANNELS_KEY, queryFn: fetchChannels, enabled: signedIn, staleTime: 30_000 })
}

/** Sort key: when the channel last had a message. */
export function lastActivity(channel: ChatChannel): number {
  const time = channel.last_message?.created_at ? Date.parse(channel.last_message.created_at) : NaN
  return Number.isNaN(time) ? (channel.last_message?.id ?? 0) : time
}

/** Followed public channels in server order, and DMs with the most recent first. */
export function useSortedChannels(): { publicChannels: ChatChannel[]; directChannels: ChatChannel[] } {
  const { data } = useChatChannels()
  return useMemo(
    () => ({
      publicChannels: data?.publicChannels ?? [],
      directChannels: [...(data?.directChannels ?? [])].sort((a, b) => lastActivity(b) - lastActivity(a))
    }),
    [data]
  )
}

/** A channel by id: from the followed list, or fetched on its own (links to channels you don't follow). */
export function useChatChannel(channelId: number) {
  const channels = useChatChannels()
  const listed = useMemo(
    () => [...(channels.data?.publicChannels ?? []), ...(channels.data?.directChannels ?? [])].find((channel) => channel.id === channelId),
    [channels.data, channelId]
  )
  return {
    channel: listed, isPending: channels.isPending, error: channels.error, refetch: channels.refetch
  }
}

/** Patches one channel in the cached list. */
export function updateCachedChannel(
  queryClient: QueryClient,
  channelId: number,
  update: (channel: ChatChannel) => ChatChannel
): void {
  queryClient.setQueryData<ChatChannelsData>(CHANNELS_KEY, (data) => {
    if (!data) return data
    const apply = (list: ChatChannel[]): ChatChannel[] =>
      list.some((channel) => channel.id === channelId) ? list.map((channel) => (channel.id === channelId ? update(channel) : channel)) : list
    return { ...data, publicChannels: apply(data.publicChannels), directChannels: apply(data.directChannels) }
  })
}

export function useChatUnreadTotals(): { unread: number; mentions: number } {
  const { data } = useChatChannels()
  const mentions = [...(data?.publicChannels ?? []), ...(data?.directChannels ?? [])].reduce((sum, c) => sum + priorityUnread(c), 0)
  return { unread: data?.unreadTotal ?? 0, mentions }
}

export function ChatUnreadSync(): null {
  const queryClient = useQueryClient()
  const signedIn = useIsSignedIn()
  useRealtime(signedIn ? '/chat' : null, (data) => {
    const event = data as { type?: string; conversation?: number } | null
    if (event && ['member','updated','dissolved','resync'].includes(event.type ?? '')) {
      const key = event.conversation ? ['chat', 'members', event.conversation] : ['chat', 'members']
      void queryClient.invalidateQueries({ queryKey: key })
    }
    void queryClient.invalidateQueries({ queryKey: CHANNELS_KEY })
    void queryClient.invalidateQueries({ queryKey: ['private-messages'] })
  })
  return null
}
