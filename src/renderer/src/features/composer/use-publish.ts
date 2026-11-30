import type { TopicView } from '../../api/types'
import type { AuthState } from '@shared/bridge'
import type { TradeConfig } from './trade'
import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { apiRequest } from '../../api/client'
import { showToast } from '../../components/toast-store'
import { paths } from '../../lib/routes'
import { AUTH_STATE_KEY, CURRENT_USER_KEY } from '../account/use-session'
import { useComposer, type ReplyTarget } from './composer-store'
import { replyDraftKey, useDrafts } from './drafts-store'
import { useComposerErrorMessage } from './errors'
import { runFollowUps, type FollowUpTask } from './follow-ups'
import { createLottery, lotteryBody, type LotteryConfig } from './lottery'
import { readGate } from './read-permission'
import { createRedEnvelope, type RedEnvelopeConfig } from './red-envelope'
import type { CreatePostResponse } from './types'
import { deleteServerDraft, NEW_MESSAGE_DRAFT_KEY, NEW_TOPIC_DRAFT_KEY } from './use-server-draft'

/** Posts with images can take the server a while; don't give up at the default 20s and invite a double post. */
const POST_TIMEOUT_MS = 60_000

export interface NewTopicInput {
  draftKey?: string
  expectedUsername?: string
  node: string
  title: string
  raw: string
  tags?: string[]
  /** Minimum trust level to read; null or undefined = everyone. */
  readPermission?: number | null
  lottery?: LotteryConfig | null
  redEnvelope?: RedEnvelopeConfig | null
  trade?: TradeConfig | null
}

export function useSubmitReply() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: ({ target, raw }: { target: ReplyTarget; raw: string }) => {
      return apiRequest<CreatePostResponse>({ method: 'POST', path: `/api/v1/topics/${target.topicId}/posts`,
        json: { raw, reply_to_post_number: target.replyToPostNumber }, priority: 'user', timeoutMs: POST_TIMEOUT_MS })
    },
    onSuccess: (response, { target }) => {
      useDrafts.getState().clearReply(replyDraftKey(target))
      // Close only this reply; the user may have opened another one meanwhile.
      const { session, close } = useComposer.getState()
      if (session?.kind === 'reply' && session.target === target) close()

      if (response.held) {
        showToast(t('composer.enqueued'), 'success')
        return
      }
      const envelope = queryClient.getQueryData<{topic:TopicView}>(['topic',target.topicId,'header'])?.topic.red_envelope
      if (envelope && !envelope.exhausted && envelope.remaining_points > 0) {
        const username = queryClient.getQueryData<AuthState>(AUTH_STATE_KEY)?.username
        void queryClient.invalidateQueries({queryKey:['points-balance',username]})
        void queryClient.invalidateQueries({queryKey:['desk-account',username,'points']})
        void queryClient.invalidateQueries({queryKey:['desk-account',username,'points-summary']})
        void queryClient.invalidateQueries({queryKey:['desk-account',username,'points-ledger']})
      }
      void queryClient.invalidateQueries({ queryKey: ['topic', target.topicId] })
      void queryClient.invalidateQueries({ queryKey: ['topic-list', 'feed', 'unanswered'] })
      showToast(t('composer.reply.sent'), 'success')
      navigate(paths.topic(target.topicId, response.post.post_number))
    }
  })
}

export function useSubmitTopic() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const describe = useComposerErrorMessage()

  return useMutation({
    mutationFn: async (input: NewTopicInput) => {
      return apiRequest<CreatePostResponse & { topic: { id: number } }>({ method: 'POST', path: '/api/v1/topics',
        json: { node: input.node, title: input.title, raw: input.raw, tags: input.tags, ...readGate(input.readPermission), draft_key: input.draftKey ?? NEW_TOPIC_DRAFT_KEY },
        expectedUsername: input.expectedUsername, priority: 'user', timeoutMs: POST_TIMEOUT_MS })
    },
    onSuccess: (response, input) => {
      useDrafts.getState().clearTopic(input.draftKey, input.expectedUsername)
      if (input.expectedUsername && queryClient.getQueryData<AuthState>(AUTH_STATE_KEY)?.username !== input.expectedUsername) return
      const { session, close } = useComposer.getState()
      if (session?.kind === 'topic' && (session.options.draftKey ?? NEW_TOPIC_DRAFT_KEY) === (input.draftKey ?? NEW_TOPIC_DRAFT_KEY)) close()

      if (response.held) {
        showToast(t(input.lottery || input.redEnvelope || input.trade ? 'composer.enqueuedExtras' : 'composer.enqueued'), 'success')
        return
      }
      void queryClient.invalidateQueries({ queryKey: ['topic-list'] })
      showToast(t('composer.topic.published'), 'success')
      const topicId = response.topic.id
      navigate(paths.topic(topicId))
      const tasks: FollowUpTask[] = []
      // Create the envelope promptly so early replies can participate.
      if (input.redEnvelope) {
        const config = input.redEnvelope
        tasks.push({
          kind: 'redEnvelope',
          run: async () => {
            await createRedEnvelope(topicId, config)
            void queryClient.invalidateQueries({ queryKey: ['topic', topicId] })
            void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY })
            void queryClient.invalidateQueries({ queryKey: ['points-balance'] })
          }
        })
      }
      if (input.lottery) {
        const body = lotteryBody(input.lottery, input.title)
        tasks.push({
          kind: 'lottery',
          run: async () => {
            await createLottery(response.post.id, body)
            void queryClient.invalidateQueries({ queryKey: ['topic', topicId] })
          }
        })
      }
      if (input.trade) {
        const trade = input.trade
        tasks.push({
          kind: 'trade',
          run: async () => {
            await apiRequest({ path: '/api/v1/posts/' + response.post.id + '/trade', method: 'POST', json: trade, priority: 'user' })
            void queryClient.invalidateQueries({queryKey: ['topic', topicId]})
          }
        })
      }
      if (tasks.length > 0) {
        void runFollowUps(tasks, { describe, created: (kind) => t(`composer.followUp.created.${kind}`) })
      }
    }
  })
}

export interface MessageInput {
  recipients: string[]
  title: string
  raw: string
}

/** INBOX-05: a new private message to users and groups. */
export function useSubmitMessage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pendingGroup = useRef<{ key: string; id: number } | null>(null)

  return useMutation({
    mutationFn: async ({ recipients, title, raw }: MessageInput) => {
      if (recipients.length === 1) {
        const peer = encodeURIComponent(recipients[0])
        await apiRequest({ method: 'POST', path: `/api/v1/messages/${peer}`, json: { raw: [title, raw].filter(Boolean).join('\n\n') }, priority: 'user' })
        return `/chat/@${peer}`
      }
      const key = JSON.stringify([title, [...recipients].sort()])
      if (pendingGroup.current?.key !== key) {
        const { group } = await apiRequest<{ group: { id: number } }>({ method: 'POST', path: '/api/v1/chat/groups',
          json: { name: title, usernames: recipients }, priority: 'user' })
        pendingGroup.current = { key, id: group.id }
      }
      const { id } = pendingGroup.current
      await apiRequest({ method: 'POST', path: `/api/v1/chat/channels/${id}/messages`, json: { raw }, priority: 'user' })
      return `/chat/${id}`
    },
    onSuccess: (route) => {
      void queryClient.invalidateQueries({ queryKey: ['chat'] })
      void deleteServerDraft(NEW_MESSAGE_DRAFT_KEY).catch(() => undefined)
      useDrafts.getState().clearMessage()
      const { session, close } = useComposer.getState()
      if (session?.kind === 'message') close()

      showToast(t('composer.message.sent'), 'success')
      navigate(route)
    }
  })
}
