import type { TradeConfig } from './trade'
import type { SetStateAction } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ReplyTarget } from './composer-store'
import type { LotteryConfig } from './lottery'
import type { RedEnvelopeConfig } from './red-envelope'
import type { TopicPoll } from './topic-poll'

export interface ReplyDraft {
  raw: string
  updatedAt: number
}

export interface TopicDraft {
  categoryId?: number
  title: string
  raw: string
  tags?: string[]
  /** Positive tier, zero for signed-in members, or null for public topics. */
  readPermission?: number | null
  lottery?: LotteryConfig | null
  redEnvelope?: RedEnvelopeConfig | null
  trade?: TradeConfig | null
  poll?: TopicPoll
  topicType?: 'standard' | 'poll' | 'lottery' | 'redEnvelope' | 'trade'
  updatedAt: number
}

type TopicFields = Omit<TopicDraft, 'updatedAt'>

export interface MessageDraft {
  recipients: string[]
  title: string
  raw: string
  updatedAt: number
}

type MessageFields = Omit<MessageDraft, 'updatedAt'>

interface TopicBucket {
  topic: TopicDraft | null
  namedTopics: Record<string,TopicDraft>
}

interface DraftsState extends TopicBucket {
  replies: Record<string, ReplyDraft>
  topicOwner?: string
  otherAccounts?: Record<string, TopicBucket>
  message: MessageDraft | null
  setReply: (key: string, next: SetStateAction<string>) => void
  clearReply: (key: string) => void
  updateTopic: (update: (draft: TopicFields) => Partial<TopicFields>, key?: string, username?: string) => void
  clearTopic: (key?: string, username?: string) => void
  updateMessage: (update: (draft: MessageFields) => Partial<MessageFields>) => void
  clearMessage: () => void
}

/** Oldest reply drafts beyond this are dropped so localStorage stays small. */
const MAX_REPLY_DRAFTS = 30

const EMPTY_TOPIC: TopicFields = { title: '', raw: '' }
const EMPTY_MESSAGE: MessageFields = { recipients: [], title: '', raw: '' }

export function replyDraftKey(target: Pick<ReplyTarget, 'topicId' | 'replyToPostNumber'>): string {
  return `${target.topicId}:${target.replyToPostNumber ?? 0}`
}

function resolve(next: SetStateAction<string>, current: string): string {
  return typeof next === 'function' ? next(current) : next
}

function pruned(replies: Record<string, ReplyDraft>): Record<string, ReplyDraft> {
  const entries = Object.entries(replies)
  if (entries.length <= MAX_REPLY_DRAFTS) return replies
  entries.sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
  return Object.fromEntries(entries.slice(0, MAX_REPLY_DRAFTS))
}

/**
 * Local drafts (COMP-06's on-device fallback): one per topic + reply target,
 * and one new topic. Writes are synchronous, so async upload results can
 * update a draft even after its editor has closed.
 */
export const useDrafts = create<DraftsState>()(
  persist(
    (set) => ({
      replies: {},
      topic: null,
      namedTopics: {},
      message: null,
      setReply: (key, next) =>
        set((state) => {
          const raw = resolve(next, state.replies[key]?.raw ?? '')
          const replies = { ...state.replies }
          if (raw.trim() === '') delete replies[key]
          else replies[key] = { raw, updatedAt: Date.now() }
          return { replies: pruned(replies) }
        }),
      clearReply: (key) =>
        set((state) => {
          if (!(key in state.replies)) return state
          const replies = { ...state.replies }
          delete replies[key]
          return { replies }
        }),
      updateTopic: (update, key, username) =>
        set((state) => {
          const bucket = accountTopicDrafts(state, username)
          const current = selectTopicDraft(state, key, username) ?? { ...EMPTY_TOPIC, updatedAt: 0 }
          const next = { ...current, ...update(current), updatedAt: Date.now() }
          const fields = key && key !== 'new_topic' ? { namedTopics: { ...bucket.namedTopics,[key]:next } } : { topic:next }
          return updateTopicBucket(state, username, { topic: bucket.topic, namedTopics: bucket.namedTopics, ...fields })
        }),
      clearTopic: (key, username) => set(state => {
        const bucket = accountTopicDrafts(state, username)
        if (!key || key === 'new_topic') return updateTopicBucket(state, username, { topic:null, namedTopics:bucket.namedTopics })
        const namedTopics = {...bucket.namedTopics}
        delete namedTopics[key]
        return updateTopicBucket(state, username, {topic:bucket.topic, namedTopics})
      }),
      updateMessage: (update) =>
        set((state) => {
          const current = state.message ?? { ...EMPTY_MESSAGE, updatedAt: 0 }
          return { message: { ...current, ...update(current), updatedAt: Date.now() } }
        }),
      clearMessage: () => set({ message: null })
    }),
    { name: 'nodeloc.composer-drafts' }
  )
)

/** The first signed-in account inherits drafts written before account scoping. */
export function accountTopicDrafts(state: DraftsState, username?: string): TopicBucket {
  if (!username || !state.topicOwner || state.topicOwner === username) return state
  return state.otherAccounts && Object.hasOwn(state.otherAccounts, username)
    ? state.otherAccounts[username] : { topic: null, namedTopics: {} }
}

function updateTopicBucket(state: DraftsState, username: string | undefined, bucket: TopicBucket): Partial<DraftsState> {
  if (!username || !state.topicOwner || state.topicOwner === username) return { ...bucket, topicOwner: state.topicOwner ?? username }
  return { otherAccounts: { ...state.otherAccounts, [username]: bucket } }
}

export function selectTopicDraft(state: DraftsState, key?: string, username?: string): TopicDraft | null {
  const bucket = accountTopicDrafts(state, username)
  return key && key !== 'new_topic' ? bucket.namedTopics[key] ?? null : bucket.topic
}
