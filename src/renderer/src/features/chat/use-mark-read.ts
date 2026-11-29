import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { CHANNELS_KEY, markChannelRead } from './chat-api'
import type { ChatChannelsData } from './types'
import { updateCachedChannel } from './use-channels'
import type { Timeline } from './use-timeline'

const THROTTLE_MS = 2000

export function useWindowFocused(): boolean {
  const [focused, setFocused] = useState(() => document.hasFocus())
  useEffect(() => {
    const onFocus = (): void => setFocused(true)
    const onBlur = (): void => setFocused(false)
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
    }
  }, [])
  return focused
}

interface MarkReadOptions {
  channelId: number
  timeline: Timeline
  atBottom: boolean
}

/**
 * Reports the read position while the newest message is on screen in a
 * focused window, at most every two seconds. Clears the channel's unread
 * badge locally at the same time.
 */
export function useMarkRead({ channelId, timeline, atBottom }: MarkReadOptions): void {
  const queryClient = useQueryClient()
  const focused = useWindowFocused()
  const marked = useRef(0)
  const lastSentAt = useRef(0)
  const newest = timeline.confirmed[timeline.confirmed.length - 1]
  const ready = timeline.status === 'ready' && !timeline.fromSnapshot && !timeline.canLoadFuture

  useEffect(() => {
    if (!ready || !atBottom || !focused || !newest || newest.id <= marked.current) return
    const messageId = newest.id
    const id = channelId || newest.chat_channel_id
    if (!id) return

    const timer = setTimeout(
      () => {
        const data = queryClient.getQueryData<ChatChannelsData>(CHANNELS_KEY)
        const channel = data && [...data.publicChannels, ...data.directChannels].find((candidate) => candidate.id === id)
        const alreadyRead =
          (channel?.current_user_membership?.last_read_message_id ?? 0) >= messageId && !channel?.tracking.unread_count
        if (alreadyRead) return
        marked.current = messageId
        lastSentAt.current = Date.now()
        void markChannelRead(id, messageId).then(() => {
          updateCachedChannel(queryClient, id, current => ({
            ...current, tracking: { ...current.tracking, unread_count: 0, mention_count: 0 },
            current_user_membership: { ...current.current_user_membership, last_read_message_id: messageId }
          }))
          void queryClient.invalidateQueries({ queryKey: CHANNELS_KEY })
        }, () => { if (marked.current === messageId) marked.current = 0 })
      },
      Math.max(0, lastSentAt.current + THROTTLE_MS - Date.now())
    )
    return () => clearTimeout(timer)
  }, [ready, atBottom, focused, newest, channelId, queryClient])
}
