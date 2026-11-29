import { CircleAlert, Hash, Bell, BellOff, LockKeyhole, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DetailDrawerButton } from '../../layout/PanelControls'
import { Link, Navigate, useParams } from 'react-router'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiRequest, isApiErrorKind } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Avatar } from '../../components/Avatar'
import { Button, IconButton } from '../../components/Button'
import { EmptyState } from '../../components/EmptyState'
import { SkeletonCircle, SkeletonGroup, SkeletonLine } from '../../components/Skeleton'
import { NotFoundPage } from '../../layout/NotFoundPage'
import { showToast } from '../../components/toast-store'

import { useCurrentUser, useIsSignedIn } from '../account/use-session'
import styles from './ChatChannelPage.module.css'
import { ConversationMenu } from './ChatManagement'
import { ChatConversation } from './ChatConversation'
import { ChatSignInPrompt } from './ChatHomePage'
import { useChatStore } from './chat-store'
import { channelTitle, directMessageUsers, isDirectMessage } from './chat-text'
import type { ChatChannel, TimelineMessage } from './types'
import { useChatChannel, useChatChannels } from './use-channels'
import { CHANNELS_KEY, directChannel, fetchMessages } from './chat-api'

export function ChatChannelPage(): React.JSX.Element {
  const { channelId: channelParam, messageId: messageParam } = useParams()
  const signedIn = useIsSignedIn()
  const channelId = Number(channelParam)
  const messageId = messageParam ? Number(messageParam) : undefined

  if (channelParam?.startsWith('~') && channelParam.length > 1)
    return signedIn ? <ChannelSlug slug={channelParam.slice(1)} /> : <ChatSignInPrompt />
  if (channelParam?.startsWith('@') && channelParam.length > 1)
    return signedIn ? (
      <DirectView key={channelParam} peer={channelParam.slice(1)} messageId={messageId} />
    ) : (
      <ChatSignInPrompt />
    )
  if (!Number.isInteger(channelId) || (messageParam && !Number.isInteger(messageId))) return <NotFoundPage />
  if (!signedIn) return <ChatSignInPrompt />
  return <ChannelView key={channelId} channelId={channelId} messageId={messageId} />
}

function ChannelSlug({ slug }: { slug: string }): React.JSX.Element {
  const overview = useChatChannels()
  const errorMessage = useErrorMessage()
  const { t } = useTranslation()
  if (overview.isPending) return <SkeletonLine width={0.5} />
  if (overview.isError)
    return (
      <EmptyState
        title={errorMessage(overview.error)}
        action={<Button onClick={() => void overview.refetch()}>{t('common.retry')}</Button>}
      />
    )
  const channel = overview.data.publicChannels.find((c) => c.slug === slug)
  return channel ? <Navigate to={'/chat/' + channel.id} replace /> : <NotFoundPage />
}

function DirectView({ peer, messageId }: { peer: string; messageId?: number }): React.JSX.Element {
  const { t } = useTranslation()
  const overview = useChatChannels()
  const channel =
    overview.data?.directChannels.find((c) => c.peer?.toLowerCase() === peer.toLowerCase()) ?? directChannel(peer)
  return (
    <section className={styles.page}>
      <ChannelHeader channel={channel} title={peer} />
      <ChatConversation
        key={peer + '-' + (messageId ?? 'latest')}
        channel={channel}
        targetMessageId={messageId}
        placeholder={t('chat.composer.placeholder', { title: peer })}
      />
    </section>
  )
}

function ChannelView({ channelId, messageId }: { channelId: number; messageId?: number }): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const userId = useCurrentUser()?.id
  const { channel, isPending, error, refetch } = useChatChannel(channelId)

  // A thread from another channel doesn't belong in this channel's panel.
  useEffect(() => {
    const { thread, closeThread } = useChatStore.getState()
    if (thread && thread.channelId !== channelId) closeThread()
  }, [channelId])

  if (isPending) {
    return (
      <section className={styles.page}>
        <header className={styles.header}>
          <SkeletonGroup className={styles.headerSkeleton}>
            <SkeletonCircle size={24} />
            <SkeletonLine width={0.6} height={14} />
          </SkeletonGroup>
        </header>
      </section>
    )
  }

  if (!channel) {
    const missing = !error || isApiErrorKind(error, 'notFound', 'forbidden')
    return (
      <EmptyState
        icon={missing ? <LockKeyhole /> : <CircleAlert />}
        title={missing ? t('chat.channel.notFound') : errorMessage(error)}
        action={
          missing ? undefined : (
            <Button variant="primary" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          )
        }
      />
    )
  }

  const title = channelTitle(channel, userId)
  return (
    <section className={styles.page}>
      <ChannelHeader channel={channel} title={title} />
      <ChatConversation
        key={messageId ?? 'latest'}
        channel={channel}
        targetMessageId={messageId}
        placeholder={t('chat.composer.placeholder', { title: isDirectMessage(channel) ? title : `#${title}` })}
      />
    </section>
  )
}

function ChannelHeader({ channel, title }: { channel: ChatChannel; title: string }): React.JSX.Element {
  const { t } = useTranslation()
  const userId = useCurrentUser()?.id
  const direct = isDirectMessage(channel)
  const [term, setTerm] = useState('')
  const loaded = useChatStore((state) => state.loaded)
  const key = channel.peer || String(channel.id)
  const history = useInfiniteQuery({
    queryKey: ['chat', 'history-search', userId, channel.id, channel.peer],
    enabled: Boolean(term.trim()), initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchMessages(channel.id, channel.peer,
      pageParam ? { direction: 'past', targetMessageId: pageParam } : {}),
    getNextPageParam: page => page.meta?.can_load_more_past && page.messages.length
      ? Math.min(...page.messages.map(message => message.id)) : undefined,
    staleTime: 60_000
  })
  const searchable = new Map<number, TimelineMessage>(history.data?.pages.flatMap(page => page.messages.map(message => [message.id, message] as const)))
  for (const message of loaded?.key === key ? loaded.messages : []) searchable.set(message.id, message)
  const searchTerm = term.trim().toLowerCase()
  const hits = searchTerm ? [...searchable.values()].filter(message =>
    !message.deleted_at && !message.staged_id && message.message?.toLowerCase().includes(searchTerm)
  ).sort((a,b) => b.id - a.id) : []
  const queries = useQueryClient()
  const describe = useErrorMessage()
  const muted = channel.current_user_membership?.muted
  const toggleMute = useMutation({
    mutationFn: () =>
      apiRequest({
        method: muted ? 'DELETE' : 'PUT',
        path: '/api/v1/chat/conversations/' + channel.id + '/mute',
        priority: 'user'
      }),
    onSuccess: () => queries.invalidateQueries({ queryKey: CHANNELS_KEY }),
    onError: (e) => showToast(describe(e), 'danger')
  })

  return (
    <header className={styles.header}>
      <span className={styles.icon}>
        {direct ? (
          <span className={styles.avatars}>
            {directMessageUsers(channel, userId)
              .slice(0, 3)
              .map((user) => (
                <Avatar key={user.id} template={user.avatar_template} username={user.username} size={24} />
              ))}
          </span>
        ) : (
          <Hash strokeWidth={2.5} />
        )}
      </span>
      <div className={styles.titles}>
        <h1 className={styles.title}>{title}</h1>
        {channel.description && (
          <p className={styles.description} title={channel.description}>
            {channel.description}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <DetailDrawerButton />
        <div className={styles.find}>
          <label>
            <Search size={14} />
            <input
              type="search"
              value={term}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setTerm('')
              }}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={t('chat.searchHistory')}
              aria-label={t('chat.searchHistory')}
            />
          </label>
          {term.trim() && (
            <div className={styles.hits}>
              {hits.length ? (
                hits.map((message) => (
                  <Link
                    key={message.id}
                    onClick={() => setTerm('')}
                    to={
                      '/chat/' + (channel.peer ? '@' + encodeURIComponent(channel.peer) : channel.id) + '/' + message.id
                    }
                  >
                    <strong>{message.user.username}</strong> {message.message}
                  </Link>
                ))
              ) : (
                <p>{t(history.isLoading ? 'common.loading' : 'chat.noMatches')}</p>
              )}
              {history.isError && <Button size="sm" onClick={() => void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch())}>{t('common.retry')}</Button>}
              {history.hasNextPage && !history.isFetchNextPageError && <Button size="sm" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>{t('chat.searchOlder')}</Button>}
            </div>
          )}
        </div>
        {channel.id > 0 && channel.current_user_membership?.following !== false && (
          <IconButton
            label={t(muted ? 'chat.unmute' : 'chat.mute')}
            aria-pressed={muted}
            disabled={toggleMute.isPending}
            onClick={() => toggleMute.mutate()}
          >
            {muted ? <BellOff /> : <Bell />}
          </IconButton>
        )}
        <ConversationMenu key={channel.peer || channel.id} channel={channel}/>
      </div>
    </header>
  )
}
