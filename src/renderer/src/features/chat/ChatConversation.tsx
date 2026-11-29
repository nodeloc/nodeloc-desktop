import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { showToast } from '../../components/toast-store'
import { useCurrentUser } from '../account/use-session'
import { CHANNELS_KEY } from './chat-api'
import { CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { EmptyState } from '../../components/EmptyState'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { paths } from '../../lib/routes'
import { ChatComposer } from './ChatComposer'
import styles from './ChatConversation.module.css'
import { useChatStore } from './chat-store'
import type { MessageActions } from './MessageItem'
import { MessageList } from './MessageList'
import type { ChatChannel, ChatUpload, TimelineMessage } from './types'
import { useMarkRead } from './use-mark-read'
import { useTimeline } from './use-timeline'

interface ChatConversationProps {
  channel: ChatChannel
  targetMessageId?: number
  placeholder: string
}

/**
 * Messages and a composer: a channel in the main column, or a thread in the
 * detail panel. Key it by channel, thread and target message.
 */
export function ChatConversation({ channel, targetMessageId, placeholder }: ChatConversationProps): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const errorMessage = useErrorMessage()
  const inThread = false
  const me = useCurrentUser()
  const queries = useQueryClient()
  const joined = channel.current_user_membership?.following !== false
  const join = useMutation({
    mutationFn: () => apiRequest({ method: 'PUT', path: '/api/v1/chat/channels/' + channel.id + '/membership', priority: 'user' }),
    onSuccess: () => queries.invalidateQueries({ queryKey: CHANNELS_KEY }),
    onError: err => showToast(errorMessage(err), 'danger')
  })
  const canSend = joined && (!channel.staffOnly || me?.can_moderate_chat)
  const timeline = useTimeline({ channelId: channel.id, peer: channel.peer, targetMessageId })
  const channelKey = channel.peer || String(channel.id)
  useEffect(() => {
    useChatStore.setState({ loaded: { key: channelKey, messages: timeline.messages } })
    return () => useChatStore.setState({ loaded: null })
  }, [channelKey, timeline.messages])
  const setViewing = useChatStore((state) => state.setViewing)
  const [atBottom, setAtBottom] = useState(true)
  const [replyTo, setReplyTo] = useState<TimelineMessage | null>(null)
  const [deleting, setDeleting] = useState<TimelineMessage | null>(null)
  const [highlightId, setHighlightId] = useState(targetMessageId)
  // The read position as the channel opened, for the "new" divider.
  const unreadAfterId = timeline.initialReadId
  const list = useRef<HTMLDivElement>(null)

  useMarkRead({ channelId: channel.id, timeline, atBottom: atBottom && joined })

  useEffect(() => {
    if (!inThread) setViewing({ channelId: channel.id, atBottom })
  }, [inThread, channel.id, atBottom, setViewing])

  useEffect(() => {
    if (inThread) return
    return () => setViewing(null)
  }, [inThread, setViewing])

  const actions: MessageActions = {
    reply: setReplyTo,
    requestDelete: setDeleting,
    retry: timeline.retrySend,
    discard: timeline.discard,
    jumpTo: (messageId) => {
      const element = list.current?.querySelector(`[data-message-id="${messageId}"]`)
      if (element) {
        const reducedMotion = document.documentElement.dataset.reducedMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
        element.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'instant' : 'smooth' })
        setHighlightId(messageId)
      } else if (!inThread) {
        navigate(channel.peer ? '/chat/@' + encodeURIComponent(channel.peer) + '/' + messageId : paths.chat(channel.id, messageId))
      }
    }
  }

  const submit = (text: string, uploads: ChatUpload[]): boolean | Promise<boolean> => {
    timeline.send({ text, uploads, inReplyTo: replyTo })
    setReplyTo(null)
    return true
  }

  const confirmDelete = (): void => {
    const target = deleting
    setDeleting(null)
    if (target) void timeline.remove(target)
  }

  let body: React.JSX.Element
  if (timeline.status === 'loading') {
    body = (
      <SkeletonGroup className={styles.skeleton}>
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className={styles.skeletonRow}>
            <SkeletonCircle size={inThread ? 28 : 36} />
            <div className={styles.skeletonText}>
              <SkeletonLine width={0.25} height={12} />
              <SkeletonLine width={index % 2 ? 0.8 : 0.55} />
            </div>
          </div>
        ))}
      </SkeletonGroup>
    )
  } else if (timeline.status === 'error') {
    body = (
      <EmptyState
        icon={<CircleAlert />}
        title={errorMessage(timeline.error)}
        action={<Button onClick={timeline.reload}>{t('common.retry')}</Button>}
      />
    )
  } else {
    body = (
      <MessageList
        timeline={timeline}
        channel={channel}
        inThread={inThread}
        highlightId={highlightId}
        unreadAfterId={unreadAfterId}
        actions={actions}
        onAtBottomChange={setAtBottom}
      />
    )
  }

  return (
    <div className={styles.conversation}>
      {timeline.status === 'ready' && timeline.error !== null && (
        <div className={styles.banner} role="status">
          <CircleAlert />
          <span className={styles.bannerText}>{errorMessage(timeline.error)}</span>
          <Button size="sm" variant="ghost" onClick={timeline.reload}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      <div ref={list} className={styles.list}>
        {body}
      </div>
      {!joined && <Button disabled={join.isPending} onClick={() => join.mutate()}>{t('nodes.join')}</Button>}
      {joined && !canSend && <p>{t('chat.channel.staffOnly')}</p>}
      {canSend && <ChatComposer
        placeholder={placeholder}
        replyTo={replyTo}
        disabled={timeline.status === 'error'}
        inset={!inThread}
        onCancelReply={() => setReplyTo(null)}
        onSubmit={submit}
      />}
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('chat.message.deleteTitle')}
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>{t('common.cancel')}</Button>
            <Button variant="primary" onClick={confirmDelete}>
              {t('chat.message.delete')}
            </Button>
          </>
        }
      >
        <p className={styles.dialogText}>{t('chat.message.deleteConfirm')}</p>
      </Dialog>
    </div>
  )
}
