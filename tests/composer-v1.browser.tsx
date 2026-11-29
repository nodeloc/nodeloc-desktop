import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { ApiRequest } from '../src/shared/api'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'
import { useToastStore } from '../src/renderer/src/components/toast-store'
import { useComposer } from '../src/renderer/src/features/composer/composer-store'
import { useDrafts, replyDraftKey } from '../src/renderer/src/features/composer/drafts-store'
import { defaultLottery, lotteryBody, validateLottery } from '../src/renderer/src/features/composer/lottery'
import { validateRedEnvelope } from '../src/renderer/src/features/composer/red-envelope'
import { useSaveEdit } from '../src/renderer/src/features/composer/use-edit'
import { useSubmitReply, useSubmitTopic } from '../src/renderer/src/features/composer/use-publish'
import { bodyLength, hasLegacyHiddenTags, titleLength } from '../src/renderer/src/features/composer/use-post-limits'
import { buildPollMarkdown, defaultPoll, pollNames, validatePoll } from '../src/renderer/src/features/composer/poll-markdown'
import { DAY_MS, newTopicPoll, readTopicPoll, topicPollBody, topicPollDraft, topicPollProblem } from '../src/renderer/src/features/composer/topic-poll'
import { quoteBlock } from '../src/renderer/src/features/composer/markdown-actions'
import { tagProblem } from '../src/renderer/src/features/composer/use-node-posting-rules'

import { runDraftTests } from './composer-drafts.browser'

export async function runTests(): Promise<string[]> {
  await i18next.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: {} } }, initImmediate: false })
  const passed: string[] = []
  function check(label: string, valid: boolean) {
    if (!valid) throw new Error(label)
    passed.push(label)
  }

  check('Title and body use normalized Unicode lengths', titleLength('  一   😀 二  ') === 5 && bodyLength(' 😀\r\n二 ') === 3)
  check('Legacy draft audience is disclosed for retired restrictions', ['[pay amount="30"]', '[reply]', '[UPVOTE]'].every(hasLegacyHiddenTags))
  check('Completed fenced examples remain literal', !hasLegacyHiddenTags('~~~\n[pay]example[/pay]\n~~~') && hasLegacyHiddenTags('```\n[reply]x[/reply]'))
  check('Supported audience tags retain their meaning', !hasLegacyHiddenTags('[member]local[/member] [login]private[/login]'))
  const multiple = { ...defaultPoll(), type: 'multiple' as const, optionsText: 'one\ntwo', min: '1', max: '2', title: 'Vote' }
  const poll = buildPollMarkdown(multiple, 'poll3')
  check('Multi-select polls serialize heading, results and range', !validatePoll(multiple) && poll === '## Vote\n\n[poll name=poll3 type=multiple results=always min=1 max=2 public=false]\n* one\n* two\n[/poll]')
  check('Fenced examples do not reserve poll names', pollNames('~~~\n[poll]dummy[/poll]\n~~~\n[poll]real[/poll]\n' + poll).join(',') === 'poll,poll3')
  check('Poll validation follows option, date and range bounds', validatePoll({ ...multiple, optionsText: 'A\nA' }) === 'duplicate' &&
    validatePoll({ ...multiple, optionsText: '😀'.repeat(101) + '\nB' }) === 'optionLength' &&
    validatePoll({ ...multiple, max: '3' }) === 'minMax' && validatePoll({ ...multiple, close: '2000-01-01' }) === 'closePast')
  const pollNow = Date.UTC(2026, 10, 30)
  const topicPoll = { ...newTopicPoll(), options: [' First ', 'Second'] }
  check('A new topic poll defaults to one choice and three days, and can publish without a note',
    topicPoll.type === 'regular' && topicPoll.days === '3' && topicPollProblem(topicPoll, '', pollNow) === null &&
    topicPollBody('', topicPoll, pollNow) === '[poll close=2026-12-03T00:00:00Z]\n- First\n- Second\n[/poll]')
  check('A topic poll alongside an existing Markdown poll receives a distinct name',
    pollNames(topicPollBody('[poll]\n- Left\n- Right\n[/poll]', { ...topicPoll, type: 'multiple' }, pollNow)).join() === 'poll,poll2')
  const customPoll = (instant: string) => readTopicPoll({ kind: 'poll', poll_options: ['First','Second'], poll_close: instant })!
  const cutoff = new Date(pollNow + DAY_MS * 90).toISOString()
  check('Custom closing times round-trip across time zones and must be in the next 90 days',
    topicPollDraft(customPoll(cutoff)).poll_close === cutoff && topicPollProblem(customPoll(cutoff), '', pollNow) === null &&
    !!topicPollProblem(customPoll(new Date(pollNow).toISOString()), '', pollNow) &&
    !!topicPollProblem(customPoll(new Date(pollNow + DAY_MS * 91).toISOString()), '', pollNow))
  const olderOptions = Array.from({ length: 12 }, (_, i) => String(i).padEnd(56, 'x'))
  const older = readTopicPoll({ kind: 'poll', poll_options: olderOptions, poll_type: 'multiple', poll_days: '30' })!
  check('Web drafts retain larger ballots and earlier duration presets', older.type === 'multiple' && older.days === '30' &&
    topicPollProblem(older, '', pollNow) === null && JSON.stringify(topicPollDraft(older).poll_options) === JSON.stringify(olderOptions))
  check('Citations link to the floor and quote every line', quoteBlock({ username: 'alice', postNumber: 5, text: 'one\ntwo' }, 73) === '> [@alice](/t/73#post-5)\n>\n> one\n> two\n\n')
  const policy = { min_tags: 1, tags_restricted: true, tag_options: ['Linux'] }
  check('Node tag rules enforce required and restricted tags', tagProblem([], policy) === 'min' && tagProblem(['Other'], policy) === 'restricted' && !tagProblem(['linux'], policy))

  const writes: ApiRequest[] = []
  const now = Date.UTC(2026, 0, 1)
  const maxDraw = new Date(now + 30 * 86_400_000).toISOString()
  const level = { name: '🎁'.repeat(50), prize: 'cash', quantity: '1000' }
  const lottery = {
    ...defaultLottery(), drawAt: maxDraw, minTrustLevel: '8', minParticipants: '2', maxParticipants: '2',
    minTickets: '100000', maxTickets: '100000', levels: Array.from({ length: 20 }, () => level)
  }
  const title = '🌟'.repeat(100)
  const problem = (changes: Partial<typeof lottery>) => validateLottery({ ...lottery, ...changes }, title, now)?.key
  check('Lottery accepts inclusive v1 limits, native tiers, Unicode names and equal participant bounds',
    !problem({}) && lotteryBody(lottery, title).title === title && !problem({ maxParticipants: '0' }))
  check('Lottery rejects invalid draw time, participants, ticket counts and tiers',
    problem({ drawAt: new Date(now).toISOString() }) === 'drawAt' && problem({ maxParticipants: '-1' }) === 'participants' &&
    problem({ maxParticipants: '1' }) === 'participants' && problem({ maxTickets: '100001' }) === 'tickets' &&
    problem({ minTrustLevel: '9' }) === 'trustLevel')
  check('Lottery rejects oversized titles, prize text, tier counts and winner counts',
    problem({ title: title + 'x' }) === 'title' && problem({ levels: [...lottery.levels, level] }) === 'levels' &&
    problem({ levels: [{ ...level, name: level.name + 'x' }] }) === 'level' &&
    problem({ levels: [{ ...level, prize: 'x'.repeat(201) }] }) === 'level' &&
    problem({ levels: [{ ...level, quantity: '1001' }] }) === 'winners')
  check('Red envelopes accept 1,000 shares and enforce count, average energy and known balance',
    validateRedEnvelope({ totalCount: '1000', totalPoints: '10000' }) === null &&
    validateRedEnvelope({ totalCount: '1001', totalPoints: '20000' }) === 'count' &&
    validateRedEnvelope({ totalCount: '1000', totalPoints: '9999' }) === 'points' &&
    validateRedEnvelope({ totalCount: '1', totalPoints: '10' }, 9) === 'balance')
  let held = false
  let rejectEdit = false
  window.nodeloc = { api: { request: async (request: ApiRequest) => {
    writes.push(request)
    if (request.method === 'POST' && request.path === '/api/v1/topics') {
      return { ok: true, status: 201, data: { topic: { id: 81, title: 'New topic' }, post: { id: 301, post_number: 1, html: '<p>body</p>' }, held } }
    }
    if (request.method === 'POST' && request.path === '/api/v1/topics/81/posts') {
      return { ok: true, status: 201, data: { post: { id: 407, post_number: 9, reply_to_post_number: 4, html: '<p>reply</p>' }, held } }
    }
    if (request.method === 'POST' && request.path === '/api/v1/posts/301/trade') {
      return { ok: true, status: 201, data: { trade: {id: 7} } }
    }
    if (request.method === 'PATCH' && request.path === '/api/v1/posts/301') {
      return rejectEdit ? { ok: false, error: { status: 422, kind: 'unprocessable' } } : { ok: true, status: 204, data: null }
    }
    throw new Error('Unexpected request ' + request.method + ' ' + request.path)
  } } } as unknown as typeof window.nodeloc

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(SITE_QUERY_KEY, { categories: [{ id: 2, slug: 'new-node' }], notification_types: {}, post_action_types: [], trust_levels: {} })
  let hooks!: { topic: ReturnType<typeof useSubmitTopic>; reply: ReturnType<typeof useSubmitReply>; edit: ReturnType<typeof useSaveEdit> }
  function Harness() {
    hooks = { topic: useSubmitTopic(), reply: useSubmitReply(), edit: useSaveEdit() }
    return <span>{useLocation().pathname}</span>
  }
  const untilRoute = async (route: string) => {
    const deadline = Date.now() + 2000
    while (container.textContent !== route && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10))
    check('Navigated to ' + route, container.textContent === route)
  }
  const requestBody = (index: number) => JSON.stringify(writes[index].json)
  try {
    flushSync(() => root.render(<QueryClientProvider client={client}><MemoryRouter><Harness /></MemoryRouter></QueryClientProvider>))
    const topic = { node: 'old-node', title: 'New topic', raw: 'body', tags: ['news'], readPermission: 2 }
    useComposer.getState().openNewTopic()
    useDrafts.getState().updateTopic(() => ({ title: topic.title, raw: topic.raw }))
    await hooks.topic.mutateAsync(topic)
    check('Topic sends v1 slug, Markdown, tags, visibility and server draft key', requestBody(0) === JSON.stringify({
      node: topic.node, title: topic.title, raw: topic.raw, tags: topic.tags, min_trust_level: 2, login_only: false, draft_key: 'new_topic'
    }))
    check('Published topic closes composer and clears draft', !useComposer.getState().session && !useDrafts.getState().topic)
    await untilRoute('/t/81')

    const target = { topicId: 81, topicTitle: topic.title, replyToPostNumber: 4 }
    useComposer.getState().openReply(target)
    useDrafts.getState().setReply(replyDraftKey(target), 'reply')
    await hooks.reply.mutateAsync({ target, raw: 'reply' })
    check('Nested reply targets the floor using JSON', requestBody(1) === '{"raw":"reply","reply_to_post_number":4}')
    check('Published reply clears its draft', !useDrafts.getState().replies[replyDraftKey(target)])
    await untilRoute('/t/81/9')

    held = true
    await hooks.topic.mutateAsync({ ...topic, redEnvelope: { totalPoints: '20', totalCount: '2' } })
    check('Held topic shows review status without creating extras or navigating', writes.length === 3 && container.textContent === '/t/81/9' && useToastStore.getState().toast?.message === 'composer.enqueuedExtras')
    await hooks.reply.mutateAsync({ target, raw: 'awaiting review' })
    check('Held reply shows review status', writes.length === 4 && useToastStore.getState().toast?.message === 'composer.enqueued')

    const editTarget = { topicId: 81, postId: 301, postNumber: 1, topicTitle: topic.title, isFirstPost: true }
    const baseline = { raw: 'body', title: topic.title, categoryId: 1, tags: ['news'], readPermission: 2 }
    const next = { raw: 'replacement', title: ' Updated ', categoryId: 2, tags: [], readPermission: null }
    const edit = { target: editTarget, baseline, next, editReason: ' clarify ', lottery: null }
    useComposer.getState().openEdit(editTarget)
    let unresolved = false
    try { await hooks.edit.mutateAsync({ ...edit, next: { ...next, categoryId: 99 } }) } catch { unresolved = true }
    check('An unknown node prevents a partial edit', unresolved && writes.length === 4)
    rejectEdit = true
    let rejected = false
    try { await hooks.edit.mutateAsync(edit) } catch { rejected = true }
    check('Rejected atomic edit keeps editor open and sends one write', rejected && writes.length === 5 && useComposer.getState().session?.kind === 'edit')
    rejectEdit = false
    await hooks.edit.mutateAsync(edit)
    check('First-post edit sends all changed fields in one PATCH', writes.length === 6 && writes[5].method === 'PATCH' &&
      requestBody(5) === JSON.stringify({ raw: 'replacement', reason: 'clarify', title: 'Updated', node: 'new-node', tags: [], min_trust_level: 0, login_only: false }))
    check('Retried edit submits identical fields and closes after success', requestBody(4) === requestBody(5) && !useComposer.getState().session)
    await hooks.edit.mutateAsync({ ...edit, baseline: next, next: { ...next, readPermission: 0 } })
    check('Switching a public topic to members-only sets login_only', requestBody(6) === JSON.stringify({
      raw: next.raw, reason: 'clarify', min_trust_level: 0, login_only: true
    }))
    held = false
    const trade = {kind:'sell' as const,unit_price_cents:680,quantity:3,allow_bargain:true,seller_pays_fee:true,delivery:'Digital'}
    await hooks.topic.mutateAsync({...topic,trade})
    check('Publishing a trade attaches the listing to the created opening post with integer-cent pricing', writes.at(-1)?.path === '/api/v1/posts/301/trade' && JSON.stringify(writes.at(-1)?.json) === JSON.stringify(trade))
    passed.push(...await runDraftTests())
    return passed
  } finally {
    root.unmount()
    client.clear()
    container.remove()
    useToastStore.getState().dismiss()
  }
}
