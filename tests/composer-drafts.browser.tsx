import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import type { ApiRequest } from '../src/shared/api'
import { ReplyDock } from '../src/renderer/src/features/composer/ReplyDock'
import { useDrafts, replyDraftKey } from '../src/renderer/src/features/composer/drafts-store'
import { topicDraftKey, useServerDraft, type DraftData, type ServerDraft } from '../src/renderer/src/features/composer/use-server-draft'

function gate() {
  let open!: () => void
  const promise = new Promise<void>(resolve => { open = resolve })
  return { open, promise }
}

export async function runDraftTests(): Promise<string[]> {
  const checks: string[] = []
  const check = (label: string, valid: boolean) => {
    if (!valid) throw new Error(label)
    checks.push(label)
  }
  const originalBridge = window.nodeloc
  const originalTimer = window.setTimeout
  const nativeTimer = originalTimer.bind(window)
  const sleep = (ms: number) => new Promise(resolve => nativeTimer(resolve, ms))
  const until = async (condition: () => boolean) => {
    const end = Date.now() + 2000
    while (!condition() && Date.now() < end) await sleep(5)
    if (!condition()) throw new Error('Timed out waiting for ' + condition.toString())
  }
  // Speed up the actual autosave debounce without changing rendering, IPC or mutation scheduling.
  window.setTimeout = ((handler, delay, ...args) => nativeTimer(handler, delay === 5000 ? 5 : delay, ...args)) as typeof window.setTimeout

  const remote = new Map<string, { data: DraftData; revision: number }>()
  const calls: ApiRequest[] = []
  const ok = (data: unknown) => ({ ok: true, status: 200, data })
  const conflict = (errorType: string) => ({ ok: false, error: { status: 409, kind: 'conflict', errorType } })
  let holdNextPut: ReturnType<typeof gate> | undefined
  let limit = false
  let failPost = false
  const target = { topicId: 93, topicTitle: 'Topic' }
  const replyKey = topicDraftKey(target.topicId)
  window.nodeloc = { auth: { getState: async () => ({ status: 'signedOut' }) }, api: { request: async (request: ApiRequest) => {
    calls.push(request)
    if (request.path === '/api/v1/topics/93/posts') {
      if (failPost) return { ok: false, error: { status: 422, kind: 'unprocessable' } }
      remote.delete(replyKey)
      return ok({ post: { id: 101, post_number: 3 }, held: false })
    }
    if (!request.path.startsWith('/api/v1/drafts/')) return ok({})
    const key = decodeURIComponent(request.path.split('/')[4])
    if (request.method === 'POST' && request.path.endsWith('/conflict')) return ok({ revision: remote.get(key)?.revision })
    if (request.method === 'DELETE') { remote.delete(key); return ok(null) }
    if (request.method !== 'PUT') return ok({ draft: remote.get(key) ?? null })
    const held = holdNextPut
    holdNextPut = undefined
    if (held) await held.promise
    const body = request.json as { data: DraftData; revision: number; force: boolean; device: string }
    if (body.device !== 'pc') throw new Error('Invalid draft device ' + body.device)
    if (limit) return conflict('too_many_drafts')
    const current = remote.get(key)
    if (current && body.revision !== current.revision && !body.force) return conflict('draft_conflict')
    const revision = (current?.revision ?? 0) + 1
    remote.set(key, { data: body.data, revision })
    return ok({ revision, updated_at: '2026-11-29T00:00:00Z' })
  } } } as unknown as typeof window.nodeloc

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const postCount = () => calls.filter(c => c.method === 'POST' && c.path.endsWith('/posts')).length
  const writes = (key: string) => calls.filter(c => c.path === '/api/v1/drafts/' + encodeURIComponent(key) && c.method === 'PUT')
  const sentBody = (key: string, index: number) => writes(key)[index].json as { data: DraftData; revision: number; force: boolean }

  let sync!: ServerDraft
  let restored: DraftData | undefined
  function Harness({ draftKey, raw }: { draftKey: string; raw: string }) {
    sync = useServerDraft({ draftKey, data: raw ? { raw } : null, isLocalEmpty: () => !raw,
      restore: (data) => { if (data.reply_to) return false; restored = data; return true } })
    return <span>{sync.status}</span>
  }
  const render = (draftKey: string, raw: string) => flushSync(() => root.render(<Harness draftKey={draftKey} raw={raw} />))
  try {
    let blocker = holdNextPut = gate()
    useDrafts.getState().setReply(replyDraftKey(target), 'First reply')
    flushSync(() => root.render(<QueryClientProvider client={client}><MemoryRouter><ReplyDock target={target} /></MemoryRouter></QueryClientProvider>))
    await until(() => writes(replyKey).length === 1)
    const send = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'composer.reply.send')
    if (!send) throw new Error('Missing reply send button')
    failPost = true
    send.click()
    send.click()
    await sleep(20)
    check('Reply submit pauses and waits for the in-flight autosave', send.disabled && postCount() === 0)
    blocker.open()
    await until(() => postCount() === 1 && !send.disabled)
    check('Concurrent send clicks submit once and a rejected reply retains the local draft', useDrafts.getState().replies[replyDraftKey(target)]?.raw === 'First reply')
    useDrafts.getState().setReply(replyDraftKey(target), 'Revised reply')
    await until(() => remote.get(replyKey)?.data.raw === 'Revised reply')
    check('Autosave resumes after a failed reply with the last confirmed revision', sentBody(replyKey, 1).revision === 1)
    failPost = false
    send.click()
    await until(() => postCount() === 2 && !useDrafts.getState().replies[replyDraftKey(target)])
    await sleep(20)
    check('Successful reply leaves the server draft deleted', !remote.has(replyKey) && writes(replyKey).length === 2)

    const key = 'new_topic'
    blocker = holdNextPut = gate()
    render(key, 'first')
    await until(() => writes(key).length === 1)
    render(key, 'second')
    await sleep(20)
    render(key, 'latest')
    await sleep(20)
    check('Edits during an in-flight PUT do not send concurrent revisions', writes(key).length === 1)
    blocker.open()
    await until(() => remote.get(key)?.data.raw === 'latest')
    check('Queued edits coalesce to the latest value using the acknowledged revision', writes(key).length === 2 && sentBody(key, 1).revision === 1)

    blocker = holdNextPut = gate()
    render(key, 'discard this')
    await until(() => writes(key).length === 3)
    const beforeDiscard = calls.length
    const discarded = sync.discard()
    flushSync(() => root.render(null))
    restored = undefined
    render(key, '')
    await sleep(20)
    check('Discard and reopening wait for a pending save', calls.length === beforeDiscard)
    blocker.open()
    await discarded
    await until(() => calls.length >= beforeDiscard + 2)
    check('Reopening reads only after discard deletes the acknowledged PUT', calls[beforeDiscard].method === 'DELETE' && !calls[beforeDiscard + 1].method && !remote.has(key) && !restored)

    const anotherFloor = 'topic:95'
    remote.set(anotherFloor, { data: { raw: 'replying to seven', reply_to: 7 }, revision: 3 })
    render(anotherFloor, '')
    await until(() => calls.some(c => c.path.endsWith('topic%3A95')))
    await sleep(20)
    await sync.discard()
    check('A different reply target keeps its server draft when an empty composer is discarded', remote.get(anotherFloor)?.revision === 3)

    const other = 'topic:94'
    limit = true
    render(other, 'local')
    await until(() => sync.status === 'local')
    check('The draft quota 409 is reported as local-only', writes(other).length === 1)
    limit = false
    remote.set(other, { data: { raw: 'from phone' }, revision: 4 })
    render(other, 'different')
    await until(() => sync.status === 'conflict')
    await sync.loadTheirs()
    const resolve = calls.find(c => c.path.endsWith('/conflict'))
    check('Choosing the remote draft resolves the held version and restores current server data',
      JSON.stringify(resolve?.json) === '{"use":"current"}' && restored?.raw === 'from phone')
    render(other, 'from phone')
    remote.set(other, { data: { raw: 'newer phone edit' }, revision: 5 })
    render(other, 'keep local')
    await until(() => sync.status === 'conflict')
    sync.keepMine()
    await until(() => remote.get(other)?.data.raw === 'keep local')
    check('Choosing the local draft force-saves only after a real revision conflict',
      sentBody(other, writes(other).length - 1).force && remote.get(other)?.revision === 6)
    return checks
  } finally {
    root.unmount()
    client.clear()
    container.remove()
    await sleep(10)
    window.nodeloc = originalBridge
    window.setTimeout = originalTimer
  }
}
