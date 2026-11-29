import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { useRealtime } from '../../lib/realtime'
import { useCurrentUser } from '../account/use-session'
import {
  deleteMessage,
  fetchMessages,
  PAGE_SIZE,
  sendMessage,
  type SendInput
} from './chat-api'
import { createStagedId, textToCooked } from './chat-text'
import type { ChatMessage, ChatUpload, TimelineMessage } from './types'

export interface SendDraft {
  text: string
  uploads: ChatUpload[]
  inReplyTo?: ChatMessage | null
}

interface TimelineOptions {
  channelId: number
  peer?: string
  /** Opens around this message instead of at the latest page. */
  targetMessageId?: number
}

export interface TimelineState {
  initialReadId?: number
  /** Server messages, ascending by id. */
  confirmed: ChatMessage[]
  /** Optimistic sends, in the order they were sent. */
  pending: TimelineMessage[]
  status: 'loading' | 'ready' | 'error'
  error: unknown
  /** Showing the disk snapshot; the network hasn't answered yet. */
  fromSnapshot: boolean
  /** Bumps when the list is replaced by a page that doesn't overlap it (remount the scroller). */
  generation: number
  canLoadPast: boolean
  canLoadFuture: boolean
  loadingPast: boolean
  loadingFuture: boolean
  pastFailed: boolean
  /** Bumps to ask the list to scroll to the newest message. */
  scrollToLatest: number
}

export interface Timeline extends TimelineState {
  messages: TimelineMessage[]
  /** `force` retries after a failure; automatic calls don't. */
  loadPast: (force?: boolean) => void
  loadFuture: () => void
  jumpToLatest: () => void
  reload: () => void
  send: (draft: SendDraft) => void
  retrySend: (stagedId: string) => void
  discard: (stagedId: string) => void
  remove: (message: ChatMessage) => Promise<boolean>
}

const INITIAL_STATE: TimelineState = {
  confirmed: [],
  pending: [],
  status: 'loading',
  error: null,
  fromSnapshot: false,
  generation: 0,
  canLoadPast: false,
  canLoadFuture: false,
  loadingPast: false,
  loadingFuture: false,
  pastFailed: false,
  scrollToLatest: 0
}

const SNAPSHOT_VERSION = 2
const SNAPSHOT_DELAY_MS = 1500

interface Snapshot {
  version: number
  userId: number
  messages: ChatMessage[]
  canLoadPast: boolean
}

const snapshotKey = (channelId: number): string => `chat-channel-${channelId}`

function parseSnapshot(text: string | null, userId: number | undefined): Snapshot | null {
  if (!text) return null
  try {
    const snapshot = JSON.parse(text) as Snapshot
    if (snapshot.version !== SNAPSHOT_VERSION || !Array.isArray(snapshot.messages)) return null
    // The cache directory is shared by every account on this device.
    if (userId === undefined || snapshot.userId !== userId) return null
    return snapshot
  } catch {
    return null
  }
}

/** Local ids for optimistic messages; negative so they never collide with the server's. */
let nextLocalId = 0

const byId = (a: ChatMessage, b: ChatMessage): number => a.id - b.id

function mergeMessages(list: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (incoming.length === 0) return list
  const map = new Map(list.map((message) => [message.id, message]))
  for (const message of incoming) map.set(message.id, message)
  return [...map.values()].sort(byId)
}

/** Replaces one message, or removes it when `update` returns null. */
function patchMessage(list: ChatMessage[], id: number, update: (message: ChatMessage) => ChatMessage | null): ChatMessage[] {
  const index = list.findIndex((message) => message.id === id)
  if (index === -1) return list
  const next = update(list[index])
  const copy = [...list]
  if (next) copy[index] = next
  else copy.splice(index, 1)
  return copy
}

/**
 * Folds a freshly fetched page into what is shown. Older messages survive
 * only when the page overlaps them (otherwise there'd be a gap), and
 * messages that arrived by realtime during the request are kept.
 */
function mergeFresh(current: ChatMessage[], fresh: ChatMessage[], live: ReadonlySet<number>) {
  const page = [...fresh].sort(byId)
  const oldest = page[0]?.id
  const newest = page[page.length - 1]?.id ?? 0
  const arrived = current.filter((message) => live.has(message.id) && message.id > newest)
  const known = current.filter((message) => !live.has(message.id))
  const ids = new Set(page.map(message => message.id))
  const overlaps = known.some(message => ids.has(message.id))
  const older = overlaps ? known.filter((message) => message.id < oldest) : []
  return {
    confirmed: mergeMessages([...older, ...page], arrived),
    keptOlder: older.length > 0,
    replaced: !overlaps && known.length > 0
  }
}

/**
 * One channel's (or thread's) messages: disk snapshot first, then the latest
 * page, older/newer pages on demand, realtime events applied in place and
 * optimistic sends. Key the owner by channel, thread and target: state
 * starts fresh for each.
 */
export function useTimeline({ channelId, peer, targetMessageId }: TimelineOptions): Timeline {
  const me = useCurrentUser()
  const queryClient = useQueryClient()
  const errorMessage = useErrorMessage()
  const [state, setState] = useState<TimelineState>(INITIAL_STATE)
  const stateRef = useRef(state)
  stateRef.current = state
  const meRef = useRef(me)
  meRef.current = me
  const alive = useRef(true)
  const inFlight = useRef({ past: false, future: false })
  const pageVersion = useRef(0)
  const fetchingLatest = useRef(false)
  const catchUpAfterJump = useRef(false)
  /** Ids appended by realtime since the last page request started; that page may predate them. */
  const liveIds = useRef(new Set<number>())
  /** Payloads of sends not yet accepted, for retry. */
  const outbox = useRef(new Map<string, SendInput>())
  /** Server ids of accepted sends, so a fetched page can retire their placeholders. */
  const acceptedIds = useRef(new Map<string, number>())
  const reconcileTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const flushSnapshot = useRef<(() => void) | null>(null)
  const snapshotEnabled = channelId > 0 && !peer && targetMessageId === undefined

  const retirePending = (pending: TimelineMessage[], confirmed: ChatMessage[]): TimelineMessage[] => {
    if (pending.length === 0) return pending
    const ids = new Set(confirmed.map((message) => message.id))
    const next = pending.filter((message) => {
      const accepted = message.staged_id ? acceptedIds.current.get(message.staged_id) : undefined
      return accepted === undefined || !ids.has(accepted)
    })
    return next.length === pending.length ? pending : next
  }

  const loadLatest = async (mode: 'initial' | 'reconcile' | 'latest'): Promise<void> => {
    if (fetchingLatest.current && mode === 'reconcile') return
    const version = ++pageVersion.current
    fetchingLatest.current = mode === 'latest'
    inFlight.current = { past: false, future: false }
    clearTimeout(reconcileTimer.current)
    liveIds.current = new Set()
    try {
      const response = await fetchMessages(
        channelId,
        peer,
        mode === 'initial' && targetMessageId !== undefined ? { targetMessageId } : {}
      )
      if (!alive.current || version !== pageVersion.current) return
      const arrived = new Set(liveIds.current)
      setState((current) => {
        const merged = mergeFresh(current.confirmed, response.messages, arrived)
        return {
          ...current,
          confirmed: merged.confirmed,
          initialReadId: current.initialReadId ?? response.meta?.last_read_id,
          pending: retirePending(current.pending, merged.confirmed),
          status: 'ready',
          loadingPast: false,
          loadingFuture: false,
          pastFailed: false,
          error: null,
          fromSnapshot: false,
          generation: merged.replaced ? current.generation + 1 : current.generation,
          canLoadPast: merged.keptOlder
            ? current.canLoadPast
            : (response.meta?.can_load_more_past ?? response.messages.length >= PAGE_SIZE),
          canLoadFuture: response.meta?.can_load_more_future ?? false,
          scrollToLatest: mode === 'latest' ? current.scrollToLatest + 1 : current.scrollToLatest
        }
      })
    } catch (error) {
      if (!alive.current || version !== pageVersion.current || mode === 'reconcile') return
      setState((current) => ({ ...current, status: current.confirmed.length > 0 ? 'ready' : 'error', error }))
      if (mode === 'latest') showToast(errorMessage(error), 'danger')
    } finally {
      if (version === pageVersion.current) {
        fetchingLatest.current = false
        if (alive.current) setState(current => current.loadingPast || current.loadingFuture ? { ...current, loadingPast: false, loadingFuture: false } : current)
        if (alive.current && catchUpAfterJump.current) {
          catchUpAfterJump.current = false
          reconcileTimer.current = setTimeout(() => loadFuture(true), 150)
        }
      }
    }
  }

  /** Unknown events and late echoes: fetch the latest page and fold it in. */
  const scheduleReconcile = (): void => {
    if (stateRef.current.status !== 'ready' || stateRef.current.canLoadFuture) return
    clearTimeout(reconcileTimer.current)
    reconcileTimer.current = setTimeout(() => void loadLatest('reconcile'), 800)
  }

  useEffect(() => {
    alive.current = true
    if (snapshotEnabled) {
      void window.nodeloc.cache
        .read(snapshotKey(channelId))
        .then((text) => {
          const snapshot = parseSnapshot(text, meRef.current?.id)
          if (!snapshot || !alive.current) return
          setState((current) =>
            current.confirmed.length > 0 || current.status === 'ready'
              ? current
              : {
                  ...current,
                  confirmed: [...snapshot.messages].sort(byId),
                  canLoadPast: snapshot.canLoadPast,
                  status: 'ready',
                  fromSnapshot: true
                }
          )
        })
        .catch(() => undefined)
    }
    void loadLatest('initial')
    return () => {
      alive.current = false
      pageVersion.current++
      clearTimeout(reconcileTimer.current)
      flushSnapshot.current?.()
    }
    // Owners key this hook's component by channel, thread and target.
  }, [])

  // Keep the newest page on disk so reopening the channel is instant.
  useEffect(() => {
    if (!snapshotEnabled || !me || state.status !== 'ready' || state.fromSnapshot || state.canLoadFuture) return
    const { confirmed, canLoadPast } = state
    const write = (): void => {
      flushSnapshot.current = null
      const snapshot: Snapshot = {
        version: SNAPSHOT_VERSION,
        userId: me.id,
        messages: confirmed.slice(-PAGE_SIZE),
        canLoadPast: canLoadPast || confirmed.length > PAGE_SIZE
      }
      void window.nodeloc.cache.write(snapshotKey(channelId), JSON.stringify(snapshot))
    }
    flushSnapshot.current = write
    const timer = setTimeout(write, SNAPSHOT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [snapshotEnabled, me, channelId, state])

  const markDeleted = (list: ChatMessage[], id: number): ChatMessage[] =>
    patchMessage(list, id, m => ({ ...m, message: '', cooked: '', uploads: [], in_reply_to: null, deleted_at: new Date().toISOString() }))

  useRealtime('/chat', (data) => {
    const event = data as { type: string; conversation?: number; message?: number; sender_name?: string }
    if (event.type === 'resync') {
      if (fetchingLatest.current) catchUpAfterJump.current = true
      else scheduleReconcile()
      return
    }
    if (event.conversation !== channelId && !(peer && event.sender_name === peer)) return
    if (event.type === 'deleted' && typeof event.message === 'number') {
      const id = event.message
      setState(s => ({ ...s, confirmed: markDeleted(s.confirmed, id) }))
    } else if (event.type === 'new' && fetchingLatest.current) {
      catchUpAfterJump.current = true
    } else if (event.type === 'new' && !stateRef.current.canLoadFuture) {
      clearTimeout(reconcileTimer.current)
      reconcileTimer.current = setTimeout(() => {
        if (!stateRef.current.confirmed.length) void loadLatest('reconcile')
        else loadFuture(true)
      }, 150)
    }
  })

  const loadPast = (force = false): void => {
    const current = stateRef.current
    const oldest = current.confirmed[0]
    if (fetchingLatest.current || inFlight.current.past || !current.canLoadPast || current.status !== 'ready' || current.fromSnapshot || !oldest) return
    if (current.pastFailed && !force) return
    inFlight.current.past = true
    const version = pageVersion.current
    setState((s) => ({ ...s, loadingPast: true, pastFailed: false }))
    fetchMessages(channelId, peer, { direction: 'past', targetMessageId: oldest.id }).then(
      (response) => {
        if (version !== pageVersion.current) return
        inFlight.current.past = false
        if (!alive.current) return
        setState((s) => ({
          ...s,
          confirmed: mergeMessages(s.confirmed, response.messages),
          canLoadPast: response.meta?.can_load_more_past ?? response.messages.length >= PAGE_SIZE,
          loadingPast: false
        }))
      },
      () => {
        if (version !== pageVersion.current) return
        inFlight.current.past = false
        if (alive.current) setState((s) => ({ ...s, loadingPast: false, pastFailed: true }))
      }
    )
  }

  const loadFuture = (live = false): void => {
    const current = stateRef.current
    const newest = current.confirmed[current.confirmed.length - 1]
    if (fetchingLatest.current || current.status !== 'ready' || !newest || (!live && !current.canLoadFuture)) return
    if (inFlight.current.future) {
      if (live) {
        clearTimeout(reconcileTimer.current)
        reconcileTimer.current = setTimeout(() => loadFuture(true), 250)
      }
      return
    }
    inFlight.current.future = true
    const version = pageVersion.current
    setState((s) => ({ ...s, loadingFuture: true }))
    fetchMessages(channelId, peer, { direction: 'future', targetMessageId: newest.id }).then(
      (response) => {
        if (version !== pageVersion.current) return
        inFlight.current.future = false
        if (!alive.current) return
        for (const item of response.messages) liveIds.current.add(item.id)
        setState((s) => {
          const confirmed = mergeMessages(s.confirmed, response.messages)
          return {
            ...s,
            confirmed,
            pending: retirePending(s.pending, confirmed),
            canLoadFuture: response.meta?.can_load_more_future ?? response.messages.length >= PAGE_SIZE,
            loadingFuture: false
          }
        })
      },
      () => {
        if (version !== pageVersion.current) return
        inFlight.current.future = false
        if (alive.current) setState((s) => ({ ...s, loadingFuture: false, canLoadFuture: true }))
      }
    )
  }

  const jumpToLatest = (): void => {
    if (!fetchingLatest.current) void loadLatest('latest')
  }

  const reload = (): void => {
    setState((s) => ({ ...s, status: s.confirmed.length > 0 ? s.status : 'loading', error: null }))
    void loadLatest('initial')
  }

  const setSendState = (stagedId: string, sendState: TimelineMessage['send_state']): void => {
    setState((s) => ({
      ...s,
      pending: s.pending.map((message) => (message.staged_id === stagedId ? { ...message, send_state: sendState } : message))
    }))
  }

  const deliver = async (stagedId: string): Promise<void> => {
    const input = outbox.current.get(stagedId)
    if (!input) return
    setSendState(stagedId, 'sending')
    try {
      const response = await sendMessage(channelId, peer, input)
      outbox.current.delete(stagedId)
      if (!alive.current) return
      acceptedIds.current.set(stagedId, response.message.id)
      liveIds.current.add(response.message.id)
      setState(s => ({
        ...s, confirmed: mergeMessages(s.confirmed, [response.message]),
        pending: s.pending.filter(m => m.staged_id !== stagedId)
      }))
      void queryClient.invalidateQueries({ queryKey: ['chat', 'channels'] })
      void queryClient.invalidateQueries({ queryKey: ['private-messages'] })
    } catch (error) {
      if (!alive.current) return
      setSendState(stagedId, 'failed')
      showToast(errorMessage(error), 'danger')
    }
  }

  const send = (draft: SendDraft): void => {
    const user = meRef.current
    if (!user) return
    const stagedId = createStagedId()
    const reply = draft.inReplyTo
    outbox.current.set(stagedId, {
      message: draft.text,
      uploads: draft.uploads,
      inReplyToId: reply?.id
    })
    const placeholder: TimelineMessage = {
      id: --nextLocalId,
      message: draft.text,
      cooked: textToCooked(draft.text),
      created_at: new Date().toISOString(),
      user: { id: user.id, username: user.username, name: user.name, avatar_template: user.avatar_template },
      uploads: draft.uploads,
      reactions: [],
      in_reply_to: reply ? { id: reply.id, cooked: reply.cooked, excerpt: reply.excerpt, user: reply.user } : null,
      chat_channel_id: channelId,
      from_me: true,
      staged_id: stagedId,
      send_state: 'sending'
    }
    setState((s) => ({ ...s, pending: [...s.pending, placeholder] }))
    // Sending from history: the new message belongs after the present, so load it.
    if (stateRef.current.canLoadFuture) void loadLatest('latest')
    void deliver(stagedId)
  }

  const discard = (stagedId: string): void => {
    outbox.current.delete(stagedId)
    setState((s) => ({ ...s, pending: s.pending.filter((message) => message.staged_id !== stagedId) }))
  }

  const remove = async (message: ChatMessage): Promise<boolean> => {
    try {
      await deleteMessage(message.id)
      setState((s) => ({ ...s, confirmed: markDeleted(s.confirmed, message.id) }))
      return true
    } catch (error) {
      showToast(errorMessage(error), 'danger')
      return false
    }
  }

  const messages = useMemo<TimelineMessage[]>(
    () => (state.pending.length > 0 ? [...state.confirmed, ...state.pending] : state.confirmed),
    [state.confirmed, state.pending]
  )

  return {
    ...state,
    messages,
    loadPast,
    loadFuture,
    jumpToLatest,
    reload,
    send,
    retrySend: (stagedId) => void deliver(stagedId),
    discard,
    remove
  }
}
