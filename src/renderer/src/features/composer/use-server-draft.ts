import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiException, apiRequest } from '../../api/client'
import type { DraftSaveResponse, DraftShowResponse } from './types'

/** The desktop composer keeps a single draft for each new-topic or message window. */
export const NEW_TOPIC_DRAFT_KEY = 'new_topic'
export const NEW_MESSAGE_DRAFT_KEY = 'new_private_message'

export function topicDraftKey(topicId: number): string {
  return `topic:${topicId}`
}

const SAVE_DELAY_MS = 5_000
export type DraftSyncStatus = 'idle' | 'saving' | 'saved' | 'local' | 'conflict'
export type DraftData = Record<string, unknown>

export interface ServerDraft {
  status: DraftSyncStatus
  paused: boolean
  /** Stop autosave and wait for every outstanding write before posting. Only one sender can acquire the pause. */
  cancel: () => Promise<boolean>
  resume: () => void
  discard: () => Promise<void>
  keepMine: () => void
  loadTheirs: () => Promise<void>
}

interface UseServerDraftOptions {
  draftKey: string
  expectedUsername?: string
  data: DraftData | null
  restore: (data: DraftData) => boolean
  isLocalEmpty: () => boolean
}

interface Snapshot {
  content: string | null
  revision: number
}

interface DraftQueue {
  tail: Promise<void>
  remote?: Snapshot
}

const pending = new Map<string, DraftQueue>()

/** A later composer can open the same draft before the previous composer's closing save finishes. */
function queueDraft(key: string, work: (queue: DraftQueue) => Promise<void>): Promise<void> {
  const queue = pending.get(key) ?? { tail: Promise.resolve() }
  pending.set(key, queue)
  const operation = queue.tail.then(() => work(queue))
  const release = () => {
    if (queue.tail === tail) pending.delete(key)
  }
  const tail = operation.then(release, release)
  queue.tail = tail
  return operation
}

function draftQueueKey(key: string, username?: string): string {
  return JSON.stringify([username, key])
}

export function deleteServerDraft(key: string, shouldDelete = () => true, expectedUsername?: string): Promise<void> {
  return queueDraft(draftQueueKey(key, expectedUsername), async (queue) => {
    if (!shouldDelete()) return
    await apiRequest({ method: 'DELETE', path: `/api/v1/drafts/${encodeURIComponent(key)}`, expectedUsername, priority: 'background' })
    queue.remote = { content: null, revision: 0 }
  })
}

export async function waitForDraftWrites(): Promise<void> {
  await Promise.all([...pending.values()].map(queue => queue.tail))
}

export function draftString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export function useServerDraft({ draftKey, expectedUsername, data, restore, isLocalEmpty }: UseServerDraftOptions): ServerDraft {
  const [status, setStatus] = useState<DraftSyncStatus>('idle')
  const [paused, setPaused] = useState(false)
  const serialized = data ? JSON.stringify(data) : null
  const queueKey = draftQueueKey(draftKey, expectedUsername)
  // A closing composer's queued operations keep their own key, callbacks and content.
  const session = useMemo(() => ({
    active: false,
    paused: false,
    conflicted: false,
    ignoreEmpty: false,
    remote: undefined as Snapshot | undefined,
    content: null as string | null,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    restore,
    isLocalEmpty
  }), [queueKey])
  const path = `/api/v1/drafts/${encodeURIComponent(draftKey)}`
  useEffect(() => {
    session.content = serialized
    session.restore = restore
    session.isLocalEmpty = isLocalEmpty
  })

  const save = useCallback((force = false) => queueDraft(queueKey, async (queue) => {
    const remote = queue.remote ?? session.remote
    const content = session.content
    if (session.paused || !remote) return
    // A conflict requires an explicit overwrite. Ignore repeat clicks after it is resolved.
    if (session.conflicted !== force) return
    if (content === null && session.ignoreEmpty) return
    if (!force && content === remote.content) {
      session.remote = remote
      return
    }
    if (session.active) setStatus('saving')
    try {
      let revision = 0
      if (content === null) {
        await apiRequest({ method: 'DELETE', path, expectedUsername, priority: 'background' })
      } else {
        const reply = await apiRequest<DraftSaveResponse>({
          method: 'PUT', path, expectedUsername, json: { data: JSON.parse(content), revision: remote.revision, force, device: 'pc' }, priority: 'background'
        })
        revision = reply.revision
      }
      session.ignoreEmpty = false
      session.remote = queue.remote = { content, revision }
      session.conflicted = false
      if (session.active) setStatus(content === null ? 'idle' : 'saved')
    } catch (error) {
      session.conflicted = error instanceof ApiException && error.error.errorType === 'draft_conflict'
      if (session.active) setStatus(session.conflicted ? 'conflict' : 'local')
    }
  }), [queueKey, expectedUsername, path, session])

  const schedule = useCallback(() => {
    clearTimeout(session.timer)
    if (!session.paused && !session.conflicted && session.remote) {
      session.timer = setTimeout(() => void save(), SAVE_DELAY_MS)
    }
  }, [session, save])

  useEffect(() => {
    let closed = false
    session.active = true
    setPaused(false)
    setStatus('idle')
    void queueDraft(queueKey, async (queue) => {
      if (closed) return
      try {
        const { draft } = await apiRequest<DraftShowResponse>({ path, expectedUsername, query: { optional: 1 }, priority: 'foreground' })
        const remote = { content: draft ? JSON.stringify(draft.data) : null, revision: draft?.revision ?? 0 }
        session.remote = queue.remote = remote
        if (closed || session.paused) return
        if (draft && session.isLocalEmpty()) {
          if (session.restore(draft.data)) setStatus('saved')
          else session.ignoreEmpty = true // Another reply target's draft.
        }
        if (session.content !== session.remote.content) schedule()
      } catch {
        if (!closed) {
          session.remote = { content: null, revision: 0 }
          setStatus('local')
        }
      }
    })
    return () => {
      closed = true
      session.active = false
      clearTimeout(session.timer)
      if (session.remote && !session.paused && !session.conflicted) void save()
    }
  }, [queueKey, expectedUsername, path, session, schedule, save])

  useEffect(() => {
    // A previous save may still be committing a different value even if the user has reverted to the confirmed text.
    if (session.remote) schedule()
  }, [serialized, session, schedule])

  const pause = useCallback(() => {
    session.paused = true
    setPaused(true)
    clearTimeout(session.timer)
  }, [session])

  const cancel = useCallback(async () => {
    if (session.paused) return false
    pause()
    await pending.get(queueKey)?.tail
    return session.active
  }, [queueKey, session, pause])

  const resume = useCallback(() => {
    session.paused = false
    if (session.active) {
      setPaused(false)
      schedule()
    }
  }, [session, schedule])

  const discard = useCallback(() => {
    if (session.paused) return Promise.resolve()
    pause()
    // Enqueue immediately so reopening the composer also waits for the deletion.
    return deleteServerDraft(draftKey, () => !session.ignoreEmpty, expectedUsername).catch(() => {
      // The local draft remains discarded when the server cannot be reached.
    })
  }, [draftKey, expectedUsername, session, pause])

  const keepMine = useCallback(() => void save(true), [save])

  const loadTheirs = useCallback(() => queueDraft(queueKey, async (queue) => {
    if (session.paused || !session.conflicted) return
    try {
      await apiRequest({ method: 'POST', path: path + '/conflict', expectedUsername, json: { use: 'current' }, priority: 'user' })
      const { draft } = await apiRequest<DraftShowResponse>({ path, expectedUsername, query: { optional: 1 }, priority: 'user' })
      session.remote = queue.remote = { content: draft ? JSON.stringify(draft.data) : null, revision: draft?.revision ?? 0 }
      session.conflicted = false
      if (!session.active || session.paused) return
      if (draft) session.restore(draft.data)
      setStatus(draft ? 'saved' : 'idle')
    } catch {
      if (session.active) setStatus('conflict')
    }
  }), [queueKey, expectedUsername, path, session])

  return { status, paused, cancel, resume, discard, keepMine, loadTheirs }
}
