import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { NewTopicDialog } from '../src/renderer/src/features/composer/NewTopicDialog'
import { ReplyDock } from '../src/renderer/src/features/composer/ReplyDock'
import { useDrafts } from '../src/renderer/src/features/composer/drafts-store'
import type { ApiResult, UploadRequest, UploadResult } from '../src/shared/api'
import { trapsTab } from './modal-focus'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'
import { TopicHeader } from '../src/renderer/src/features/reader/TopicHeader'
import { ReaderFrame } from '../src/renderer/src/features/reader/ReaderFrame'
import type { TopicView, Post, TopicListItem } from '../src/renderer/src/api/types'
import { participatedIn } from '../src/renderer/src/features/nodes/NodeEventsPage'
import { NodeModPage } from '../src/renderer/src/features/node-mod/NodeModPage'
import { ProfileHeader } from '../src/renderer/src/features/profile/ProfileHeader'
import { ProfileTabs } from '../src/renderer/src/features/profile/ProfileTabs'
import profileMessages from '../src/renderer/src/features/profile/i18n'
import { AUTH_STATE_KEY, CURRENT_USER_KEY } from '../src/renderer/src/features/account/use-session'
import type { ProfileUser } from '../src/renderer/src/features/profile/types'
import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'

export async function runTests(): Promise<string[]> {
  await i18next.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: {} } }, initImmediate: false })
  i18next.addResourceBundle('en', 'translation', { nodeMod: { confirm: 'Apply {{action}} to #{{id}}?',
    deleteMuteDays: 'Delete post and silence in this node for {{days}} days', deleteBanDays: 'Delete post and ban from this node for {{days}} days' } })
  const passed: string[] = []
  const check = (label: string, condition: unknown) => { if (!condition) throw Error(label); passed.push(label) }
  const until = async (condition: () => unknown) => {
    const start = Date.now()
    while (!condition()) { if (Date.now() - start > 3000) throw Error('Timed out: ' + document.body.textContent); await new Promise(done => setTimeout(done, 10)) }
  }
  const requests: string[] = []
  const published: { raw?: string; node?: string; title?: string }[] = []
  const envelopes: unknown[] = []
  let postedTrade: { kind: string; unit_price_cents: number } | undefined
  let savedDraft: { data: Record<string, unknown>; revision: number } | null = null
  const user: ProfileUser = { id: 5, username: 'kat', name: 'Kat', title: null, role: 'user', tier_name: 'Gold', bio_html: '<p>Testing</p>', created_at: '2023-11-01T00:00:00Z', avatar_url: null, cover_url: null, follower_count: 18, following_count: 2, viewer_following: false, viewer_blocked: false, can_message: true, show_upvotes: true, owned_nodes: [] }
  const item = { id: 22, target_type: 'post', target_username: 'kat', topic_id: 99, topic_title: 'Review this reply', post_number: 8, status: 'pending', kind: 'pending_post', post_html: '<p>Evidence</p>', reports: [], created_at: '2026-11-12T00:00:00Z' }
  let sentReply = false
  let replyRaw: string | undefined
  let resolved = false
  let queueAccount: string | undefined
  let showReport = false
  let scope: 'site' | 'node' = 'site'
  let optionsDenied = false
  let penalty: Record<string, unknown> | undefined
  let website = ''
  let accessWrites = 0
  let allowed = true
  let policy: Record<string, unknown> | undefined
  const nodeData = { name: 'Science', description: 'Science news', color: '007a52', visibility: 'public', topic_policy: 'members', reply_policy: 'anyone', min_tags: 1, tags_restricted: true, topic_count: 7, post_count: 8, member_count: 4, tag_options: ['Tides','Oceans'] }
  const edits: { path: string; json?: unknown }[] = []
  const uploads: UploadRequest[] = []
  // A 1×1 PNG carried in the same File shape as a screenshot copied into Chromium.
  const imageBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aEVEAAAAASUVORK5CYII='), character => character.charCodeAt(0))
  const paste = (editor: HTMLTextAreaElement, options: { image?: boolean; text?: string; html?: string; itemsOnly?: boolean } = {}) => {
    editor.focus()
    const clipboardData = new DataTransfer()
    if (options.image) clipboardData.items.add(new File([imageBytes], 'screenshot.png', { type: 'image/png' }))
    if (options.text) clipboardData.setData('text/plain', options.text)
    if (options.html) clipboardData.setData('text/html', options.html)
    if (options.itemsOnly) Object.defineProperty(clipboardData, 'files', { value: new DataTransfer().files })
    return !editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  }
  const upload = async (request: UploadRequest): Promise<ApiResult<UploadResult>> => {
    uploads.push(request)
    return { ok: true, status: 201, data: {
      id: uploads.length, url: '/uploads/screenshot.png', short_url: 'upload://screenshot.png',
      original_filename: 'screenshot.png', extension: 'png', filesize: imageBytes.byteLength, width: 1, height: 1
    } }
  }
  const screenshotMarkdown = '![screenshot|1x1](upload://screenshot.png)'
  window.nodeloc = { browser: { open: async (url: string) => { website = url } }, auth: { getState: async () => ({ status: 'signedIn', username: 'kat' }) }, api: { upload, request: async (req: { path: string; method?: string; expectedUsername?: string; query?: { status?: string; kind?: string }; json?: { action?: string; options?: string[] } }) => {
    requests.push(req.path)
    if (req.path === '/api/v1/drafts/new_topic') {
      if (req.method === 'PUT') {
        savedDraft = { data: (req.json as { data: Record<string, unknown> }).data, revision: (savedDraft?.revision ?? 0) + 1 }
        return { ok: true, data: { revision: savedDraft.revision } }
      }
      if (req.method === 'DELETE') savedDraft = null
      return { ok: true, data: { draft: savedDraft } }
    }
    if (req.path === '/api/v1/node-picker/science') return { ok: true, data: { topic_template: '', posting: { min_tags: 0, tags_restricted: false, tag_options: [] } } }
    if (req.method === 'POST' && req.path === '/api/v1/topics') {
      published.push(req.json as { raw?: string; node?: string; title?: string })
      savedDraft = null
      return { ok: true, data: { topic: { id: 101 }, post: { id: 201, post_number: 1 }, held: false } }
    }
    if (req.method === 'POST' && req.path === '/api/v1/topics/101/red-envelope') {
      envelopes.push(req.json)
      return { ok: true, data: {} }
    }
    if (req.method === 'POST' && req.path === '/api/v1/posts/201/trade') {
      postedTrade = req.json as typeof postedTrade
      return { ok: true, data: {} }
    }
    if (req.path.endsWith('/drafts/topic_99') || req.path.endsWith('/drafts/topic%3A99')) return { ok: true, data: { draft: null } }
    if (req.path === '/api/v1/topics/99/posts') {
      replyRaw = (req.json as { raw?: string })?.raw
      sentReply = replyRaw === 'A quick reply'
      return { ok: true, data: { held: true, post: { id: 77, post_number: 4 } } }
    }
    if (req.path.endsWith('/access')) {
      if (req.method === 'PUT') { if (JSON.stringify(req.json) === JSON.stringify({ entries: [{ subject: 'group:18', level: 1 }] })) accessWrites++; return { ok: true, data: {} } }
      return { ok: true, data: { entries: [], groups: [{ subject: 'group:18', kind: 'group', name: 'Ocean fans' }] } }
    }
    if (req.path.endsWith('/manage')) return { ok: true, data: { can_edit: allowed, node: { ...nodeData }, rules: [], moderators: [] } }
    if (req.path === '/api/v1/chat') return { ok: true, data: { channels: [{ id: 1, slug: 'science', name: 'Ocean chat', joined: true }], directs: [], groups: [] } }
    if (req.method === 'PUT' && req.path.endsWith('/tag-policy')) { nodeData.tag_options = req.json?.options || []; edits.push(req); return { ok: true, data: {} } }
    if (req.method === 'PUT' && req.path === '/api/v1/nodes/science') { policy = req.json; return { ok: true, data: {} } }
    if (req.path.endsWith('/lottery')) return { ok: true, data: { lottery: { my_tickets: 2 } } }
    if (req.path.endsWith('/polls')) return { ok: true, data: { polls: [{ voted: true }] } }
    if (req.path.endsWith('/red-envelope')) return { ok: true, data: { red_envelope: { claims: [{ username: 'Kat' }] } } }
    if (req.path.endsWith('/stats')) return { ok: true, data: { week: { topics: 5 }, daily: [{ day: '2026-10-01', topics: 2, posts: 9, members: 3 }] } }
    if (req.path.endsWith('/mod-log')) return { ok: true, data: { logs: [{ id: 4, action: 'tag_policy.change', actor: 'kat', created_at: '2026-10-01' }] } }
    if (req.path.endsWith('/invites')) return { ok: true, data: { invites: [{ id: 8, inviter: 'kat', code: 'ABCD…', use_count: 1 }] } }
    if (req.path.endsWith('/invites/mine')) return { ok: true, data: { invite: null } }
    if (req.path.endsWith('/members')) return { ok: true, data: { members: [{ id: 20, username:'geologist', role: 'member' }] } }
    if (req.path.endsWith('/join-requests')) return { ok: true, data: { requests: [] } }
    if (req.path === '/api/v1/posts/991/moderate') {
      if (req.method === 'POST') { penalty = req.json; showReport = false; return { ok: true, data: { closed_items: [23] } } }
      if (optionsDenied) return { ok: false, error: { kind: 'forbidden', status: 403 } }
      return { ok: true, data: { scope, node: 'science', can_penalize: true, max_days: 30 } }
    }
    if (req.path.endsWith('/review')) {
      queueAccount = req.expectedUsername
      return { ok: true, data: { items: showReport ? [{ ...item, kind: 'report', id: 23, target_id: 991 }] : resolved ? [] : [item], counts: { pending: resolved ? 0 : 1 }, next_before: null } }
    }
    if (req.path.endsWith('/22/resolve')) { resolved = req.json?.action === 'approve'; return { ok: true, data: null } }
    throw Error(req.path)
  } } } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(SITE_QUERY_KEY, { categories: [], notification_types: {}, trust_levels: {}, post_action_types: [] })
  client.setQueryData(['mobile-meta'], { lottery: true, red_envelope: true })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'kat' })
  const host = document.createElement('div')
  host.style.cssText = 'display:flex;min-height:600px;width:100%'
  document.body.append(host)
  const root = createRoot(host)
  function ProfileVariants() {
    const [compact, setCompact] = useState(false)
    return <div style={{width: compact ? 320 : 800}}><button id="switch-card" onClick={() => setCompact(x => !x)}>Switch</button><ProfileHeader user={user} onOpenProfile={compact ? () => setCompact(false) : undefined} /></div>
  }
  try {
    const part = (kind: 'lottery'|'red_envelope'|'poll', username: string) => participatedIn({ id: 19, op_post_id: 113, special: { kind } } as TopicListItem, username)
    check('Event filters use the viewer’s tickets, claimed envelope and ballot', await part('lottery','kat') && await part('red_envelope','kat') && !await part('red_envelope','other') && await part('poll','kat'))
    root.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/n/science/mod/channels']}><Routes><Route path="/n/:slug/mod/:section" element={<NodeModPage />} /></Routes></MemoryRouter></QueryClientProvider>)
    await until(() => host.querySelector('a[href="/chat"]'))
    check('Desktop management sidebar measures 200 px and links real node categories', Math.round(host.querySelector('nav')!.getBoundingClientRect().width) === 200 && host.textContent?.includes('Tides'))
    check('Nodes link the site channel directory without claiming a same-named channel', !host.querySelector('a[href="/chat/1"]') && !host.textContent?.includes('Ocean chat'))
    const nav = (tab: string) => host.querySelector<HTMLAnchorElement>('nav a[href="/n/science/mod/' + tab + '"]')!.click()
    check('Node management uses the eight desktop sections in design order', Array.from(host.querySelectorAll('nav a')).map(a => a.textContent).join(',') === ['overview','channels','members','access','rules','invites','log','stats'].map(k => 'nodeMod.' + k).join(','))
    host.querySelector<HTMLButtonElement>('button[aria-label="nodeMod.down"]')!.click()
    await until(() => Array.from(host.querySelectorAll('button')).some(b => b.textContent === 'common.save' && !b.disabled))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'common.save')!.click()
    await until(() => edits.length)
    check('Category reordering preserves the node tag policy', JSON.stringify(edits[0].json) === JSON.stringify({ min_tags: 1, restricted: true, options: ['Oceans','Tides'] }))
    nav('members')
    await until(() => host.textContent?.includes('geologist'))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'nodeMod.webTools.flair')!.click()
    check('Member flair management opens the official node-specific panel', website.endsWith('/n/science/manage#flair'))
    nav('access')
    await until(() => host.querySelectorAll('select').length === 3)
    const posting = host.querySelectorAll('select')[1]
    posting.value = 'moderators'
    posting.dispatchEvent(new Event('change', { bubbles: true }))
    await until(() => Boolean(host.querySelector<HTMLButtonElement>('button[type=submit]:not(:disabled)')))
    host.querySelector<HTMLButtonElement>('button[type=submit]')!.click()
    await until(() => policy)
    check('Posting policy changes preserve name, visibility, color and reply policy', policy?.topic_policy === 'moderators' && policy.name === 'Science' && policy.reply_policy === 'anyone' && policy.visibility === 'public' && policy.color === '007a52')
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'nodeMod.addEntry')!.click()
    await until(() => host.querySelector('select[aria-label="nodeMod.accessGroup"]'))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'nodeMod.saveAccess')!.click()
    await until(() => accessWrites === 1)
    check('The access list saves actual group subjects and selected permission levels', accessWrites === 1)
    nav('log')
    await until(() => host.textContent?.includes('tag_policy.change'))
    nav('invites')
    await until(() => host.textContent?.includes('ABCD…'))
    nav('stats')
    await until(() => host.textContent?.includes('2026-10-01'))
    allowed = false
    await client.invalidateQueries({ queryKey: ['node-management', 'science'] })
    nav('rules')
    await until(() => host.querySelector('fieldset[disabled]'))
    check('Moderators without owner permissions can inspect rules and cannot write them', !host.querySelector('button[type=submit]'))
    host.querySelector<HTMLAnchorElement>('a[href="/n/science/mod/review"]')!.click()
    await until(() => host.textContent?.includes('Evidence'))
    check('Desktop queue uses a 400 px list and opens the reviewed floor', Math.round(host.querySelector('nav')!.parentElement!.getBoundingClientRect().width) === 400 && host.querySelector('a[href="/t/99/8"]'))
    check('The node queue is fetched for the current moderator', queueAccount === 'kat')
    const button = (text: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === text)
    button('nodeMod.approve')!.click()
    await until(() => button('common.cancel'))
    button('common.cancel')!.click()
    await until(() => button('nodeMod.approve'))
    check('Cancelling an in-app node decision keeps the review pending', !resolved && !requests.some(path => path.endsWith('/resolve')))
    button('nodeMod.approve')!.click()
    await until(() => button('common.confirm'))
    button('common.confirm')!.click()
    await until(() => host.textContent?.includes('nodeMod.noReview'))
    check('Approving a review refetches the node queue', resolved && requests.filter(path=>path.endsWith('/review')).length === 2)
    showReport = true
    await client.invalidateQueries({ queryKey: ['node-review','science'] })
    await until(() => host.querySelector('input[value="onlyDelete"]'))
    check('Node queue never substitutes a site-wide penalty', !host.querySelector('input[value="deleteMute"]'))
    scope = 'node'
    await client.invalidateQueries({ queryKey: ['node-moderation-options','science'] })
    await until(() => host.querySelector('input[value="deleteMute"]'))
    host.querySelector<HTMLInputElement>('input[value="deleteMute"]')!.click()
    const reason = host.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(reason, 'Repeated advertisements')
    reason.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => Array.from(host.querySelectorAll('button')).some(b => b.textContent === 'nodeMod.deleteMute' && !b.disabled))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'nodeMod.deleteMute')!.click()
    await until(() => button('common.cancel'))
    button('common.cancel')!.click()
    await until(() => button('nodeMod.deleteMute'))
    check('Cancelling a combined node penalty leaves the report and post untouched', !penalty && showReport)
    host.querySelector<HTMLInputElement>('input[value="banNode"]')!.click()
    await until(() => button('nodeMod.banNode'))
    button('nodeMod.banNode')!.click()
    await until(() => button('Delete post and ban from this node for 7 days'))
    check('Final node ban names both consequences, scope and effective duration', host.querySelector('[role="group"][aria-label*="Delete post and ban from this node for 7 days"]'))
    button('common.cancel')!.click()
    host.querySelector<HTMLInputElement>('input[value="deleteMute"]')!.click()
    await until(() => button('nodeMod.deleteMute'))
    button('nodeMod.deleteMute')!.click()
    await until(() => button('Delete post and silence in this node for 7 days'))
    optionsDenied = true
    await client.invalidateQueries({ queryKey: ['node-moderation-options','science'] })
    await until(() => !button('Delete post and silence in this node for 7 days') && !host.querySelector('input[value="deleteMute"]'))
    check('Losing penalty permission cancels the open combined decision', !penalty && !!host.querySelector('input[value="onlyDelete"]:checked'))
    optionsDenied = false
    await client.invalidateQueries({ queryKey: ['node-moderation-options','science'] })
    await until(() => host.querySelector('input[value="deleteMute"]'))
    host.querySelector<HTMLInputElement>('input[value="deleteMute"]')!.click()
    await until(() => button('nodeMod.deleteMute'))
    button('nodeMod.deleteMute')!.click()
    await until(() => button('Delete post and silence in this node for 7 days'))
    button('Delete post and silence in this node for 7 days')!.click()
    await until(() => penalty)
    check('Delete and mute sends one authorized v1 moderation action with reason and duration', penalty?.post_action === 'delete' && penalty.user_action === 'silence' && penalty.reason === 'Repeated advertisements' && penalty.days === 7)
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
    await until(() => !host.querySelector('nav') && host.textContent?.includes('account.signIn'))
    check('Sign-out hides all previously cached moderation controls', !host.querySelector('textarea, input[type=radio]'))
    root.render(<QueryClientProvider client={client}><MemoryRouter><ProfileVariants /></MemoryRouter></QueryClientProvider>)
    await until(() => host.textContent?.includes('Testing'))
    check('Full profile uses a 120 px banner', host.querySelector('section > div')!.getBoundingClientRect().height === 120)
    host.querySelector<HTMLButtonElement>('#switch-card')!.click()
    await until(() => host.querySelector('[data-compact=true]'))
    check('User card renders the 84 px cover and private-message action', host.querySelector('section > div')!.getBoundingClientRect().height === 84 && host.textContent?.includes('profile.message'))
    client.setQueryData(SITE_QUERY_KEY, { categories: [{ id: 2, slug: 'science', name: 'Science', color: '007a52' }],
      notification_types: {}, trust_levels: {}, post_action_types: [] })
    const openTopic = () => root.render(<QueryClientProvider client={client}><MemoryRouter><NewTopicDialog options={{ categoryId: 2 }} /></MemoryRouter></QueryClientProvider>)
    openTopic()
    await until(() => document.querySelector('[data-topic-compose]'))
    const dialog = document.querySelector<HTMLElement>('[role=dialog]')!
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished))
    check('Desktop compose modal measures 780 px with a 54 px header', dialog.offsetWidth === 780 && dialog.querySelector('header')!.offsetHeight === 54)
    check('Tab and Shift+Tab wrap inside the composer', trapsTab(dialog))
    const fields = dialog.querySelectorAll<HTMLElement>('[data-topic-compose] > div:first-child > div')
    check('Node and tag fields share the first row', fields.length === 2 && Math.abs(fields[0].offsetTop - fields[1].offsetTop) < 2)
    const composerButton = (label: string) => Array.from(document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')).find(b => b.textContent === label)!
    const input = (field: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const prototype = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const pollOptions = () => Array.from(document.querySelectorAll<HTMLInputElement>('[data-topic-poll] input[name="poll_option"]'))
    const note = () => document.querySelector<HTMLTextAreaElement>('[data-topic-compose] textarea')!
    const copiedImageUrl = 'https://www.nodeloc.com/uploads/screenshot.png'
    check('Pasting an image copied from a browser starts an upload in a new topic',
      paste(note(), { image: true, text: copiedImageUrl, html: `<img src="${copiedImageUrl}">` }))
    await until(() => note().value.includes(screenshotMarkdown))
    check('The new topic embeds the uploaded image using Markdown', note().value.trim() === screenshotMarkdown)
    check('Pasting copied prose accompanied by an image keeps native text paste',
      !paste(note(), { image: true, text: 'Copied Office text', html: '<p>Copied Office text</p>' }))
    input(note(), '')
    dialog.querySelector<HTMLButtonElement>('[aria-label="composer.editor.poll"]')!.click()
    await until(() => pollOptions().length === 2 && document.activeElement === pollOptions()[0])
    check('The new-topic toolbar enters the same inline poll type and focuses its first option',
      document.querySelector('[role=dialog]') === dialog && !dialog.querySelector('[data-poll-step]') &&
      composerButton('composer.topic.poll').getAttribute('aria-pressed') === 'true')
    check('Poll is selected inline alongside the editable topic title, body and publish action',
      document.querySelectorAll('[role=dialog]').length === 1 && composerButton('composer.topic.poll').getAttribute('aria-pressed') === 'true' &&
      composerButton('composer.topic.standard').getAttribute('aria-pressed') === 'false' && note().offsetHeight > 0 &&
      !!dialog.querySelector('#composer-title') && !!composerButton('composer.topic.publish') && !dialog.querySelector('[data-poll-step]'))
    const panel = dialog.querySelector<HTMLElement>('[data-topic-poll]')!
    const removeOptions = () => Array.from(panel.querySelectorAll<HTMLButtonElement>('button[aria-label]'))
    const add = composerButton('+ composer.topicPoll.add')
    check('The ballot starts with two fixed 44px, 40-character option fields', pollOptions().every(field =>
      field.maxLength === 40 && field.getBoundingClientRect().height === 44) && removeOptions().length === 2 && removeOptions().every(b => b.disabled))
    for (let count = 3; count <= 10; count++) {
      add.click()
      await until(() => pollOptions().length === count)
    }
    check('At ten options the add control is disabled', add.disabled && panel.textContent?.includes('10 / 10'))
    for (let count = 9; count >= 2; count--) {
      removeOptions().at(-1)!.click()
      await until(() => pollOptions().length === count)
    }
    composerButton('composer.poll.types.multiple').click()
    await until(() => composerButton('composer.poll.types.multiple').getAttribute('aria-pressed') === 'true')
    composerButton('composer.topicPoll.custom').click()
    await until(() => panel.querySelector('input[type=time]'))
    check('The custom duration shows both a bounded date field and a time field', !!panel.querySelector('input[type=date][min][max]'))
    panel.querySelectorAll<HTMLButtonElement>('[aria-label="composer.topicPoll.duration"] button')[2].click()
    await until(() => !panel.querySelector('input[type=time]'))
    input(dialog.querySelector<HTMLInputElement>('#composer-title')!, 'Choose an event date')
    input(note(), 'Additional details for voters.')
    input(pollOptions()[0], 'Saturday')
    composerButton('composer.topic.publish').click()
    await new Promise(done => setTimeout(done, 20))
    check('A poll with one completed option cannot publish', published.length === 0 && !!dialog.querySelector('[data-topic-poll]'))
    input(pollOptions()[1], 'Sunday')
    composerButton('composer.redEnvelope.title').click()
    await until(() => !document.querySelector('[data-topic-poll]'))
    check('Choosing a red envelope selects that type and deselects Poll',
      composerButton('composer.redEnvelope.title').getAttribute('aria-pressed') === 'true' &&
      composerButton('composer.topic.poll').getAttribute('aria-pressed') === 'false')
    composerButton('composer.topic.standard').click()
    await until(() => composerButton('composer.topic.standard').getAttribute('aria-pressed') === 'true')
    check('Switching to a standard topic keeps the body clear of generated poll markup', note().value === 'Additional details for voters.')
    composerButton('composer.topic.poll').click()
    await until(() => pollOptions().map(option => option.value).join() === 'Saturday,Sunday')
    check('Switching back to Poll restores the editable choices', composerButton('composer.topic.poll').getAttribute('aria-pressed') === 'true')
    dialog.querySelector<HTMLButtonElement>('[data-dialog-close]')!.click()
    await until(() => dialog.textContent?.includes('composer.discard.body') && dialog.querySelector('[hidden] [data-topic-compose]'))
    check('Closing a changed draft asks inside the one composer dialog', document.querySelectorAll('[role=dialog]').length === 1)
    Array.from(dialog.querySelectorAll('button')).find(b => b.textContent === 'composer.discard.cancel')!.click()
    await until(() => !dialog.querySelector('[hidden] [data-topic-compose]'))
    check('Cancelling discard restores the draft including its inline poll', pollOptions().map(option => option.value).join() === 'Saturday,Sunday')
    root.render(null)
    await until(() => savedDraft?.data.kind === 'poll')
    check('The v1 draft stores structured poll fields alongside the original body',
      JSON.stringify(savedDraft!.data.poll_options) === '["Saturday","Sunday"]' && savedDraft!.data.raw === 'Additional details for voters.' &&
      savedDraft!.data.poll_type === 'multiple' && String(savedDraft!.data.poll_days) === '7')
    useDrafts.getState().clearTopic()
    openTopic()
    await until(() => pollOptions().map(option => option.value).join() === 'Saturday,Sunday')
    check('A reopened server draft restores poll mode and the editable note', composerButton('composer.topic.poll').getAttribute('aria-pressed') === 'true' &&
      note().value === 'Additional details for voters.')
    composerButton('composer.topic.publish').click()
    await until(() => published.length === 1)
    const submitted = published[0]
    check('Publishing creates the topic and its poll in one v1 request', submitted.node === 'science' &&
      submitted.title === 'Choose an event date' && submitted.raw?.startsWith('Additional details for voters.') &&
      submitted.raw.match(/\[poll\b/g)?.length === 1 && submitted.raw.includes('type=multiple') && /close=[^\s\]]+/.test(submitted.raw) &&
      /- Saturday\n- Sunday\n\[\/poll\]/.test(submitted.raw))
    root.render(null)
    await until(() => !document.querySelector('[data-topic-compose]'))
    openTopic()
    await until(() => document.querySelector('#composer-title'))
    input(document.querySelector<HTMLInputElement>('#composer-title')!, 'Ordinary discussion')
    input(note(), 'Publish the discussion without a ballot.')
    composerButton('composer.topic.poll').click()
    await until(() => pollOptions().length === 2)
    input(pollOptions()[0], 'First')
    input(pollOptions()[1], 'Second')
    composerButton('composer.topic.standard').click()
    await until(() => !pollOptions().length)
    composerButton('composer.topic.publish').click()
    await until(() => published.length === 2)
    check('Publishing after switching back to standard omits the inactive ballot', published[1].raw === 'Publish the discussion without a ballot.')
    check('Publishing a poll or standard topic does not create a previously selected envelope', envelopes.length === 0)
    root.render(null)
    await until(() => !document.querySelector('[data-topic-compose]'))
    openTopic()
    await until(() => document.querySelector('#composer-title'))
    input(document.querySelector<HTMLInputElement>('#composer-title')!, 'Share some energy')
    input(note(), 'Energy for the next six readers.')
    composerButton('composer.redEnvelope.title').click()
    const envelopeField = (key: string) => Array.from(document.querySelectorAll('[data-topic-compose] label'))
      .find(label => label.textContent?.includes('composer.redEnvelope.' + key))?.querySelector('input')
    await until(() => envelopeField('totalPoints') && envelopeField('totalCount'))
    input(envelopeField('totalPoints')!, '360')
    input(envelopeField('totalCount')!, '6')
    composerButton('composer.topic.poll').click()
    await until(() => pollOptions().length === 2 && !envelopeField('totalCount'))
    input(pollOptions()[0], 'Unsent choice A')
    input(pollOptions()[1], 'Unsent choice B')
    composerButton('composer.redEnvelope.title').click()
    await until(() => envelopeField('totalCount') && !pollOptions().length)
    check('Returning from a filled poll restores the exact envelope amount and number of shares',
      envelopeField('totalPoints')?.value === '360' && envelopeField('totalCount')?.value === '6')
    composerButton('composer.topic.publish').click()
    await until(() => published.length === 3 && envelopes.length === 1)
    check('Publishing the restored envelope sends its values and omits every inactive poll option',
      published[2].raw === 'Energy for the next six readers.' && !JSON.stringify(published[2]).includes('Unsent choice') &&
      JSON.stringify(envelopes[0]) === '{"total":360,"count":6}')
    root.render(null)
    await until(() => !document.querySelector('[data-topic-compose]'))
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'kat' })
    client.setQueryData([...CURRENT_USER_KEY, 'kat'], user)
    client.setQueryData(['account-permissions', 'kat'], { permissions: ['trades.create'], limits: {} })
    openTopic()
    await until(() => composerButton('discover.trade'))
    composerButton('discover.trade').click()
    const tradePrice = () => document.querySelector<HTMLInputElement>('[data-topic-compose] input[step=".01"]')
    await until(tradePrice)
    const price = tradePrice()!
    const publish = composerButton('composer.topic.publish')
    check('Trade details follow the body editor and precede Publish',
      (note().compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      (price.compareDocumentPosition(publish) & Node.DOCUMENT_POSITION_FOLLOWING))
    input(document.querySelector<HTMLInputElement>('#composer-title')!, 'Selling a keyboard')
    input(note(), 'A mechanical keyboard in good condition.')
    publish.click()
    await until(() => document.body.textContent?.includes('deskAccount.invalidTrade'))
    check('A sell listing without a price cannot publish', published.length === 3)
    input(price, '42.50')
    publish.click()
    await until(() => postedTrade)
    check('Publishing a trade sends the body and the entered asking price',
      published[3].raw === 'A mechanical keyboard in good condition.' && postedTrade?.kind === 'sell' && postedTrade.unit_price_cents === 4250)
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
    const op = { id: 19, topic_id: 99, post_number: 1, username: 'kat', user_id: 5, version: 1, created_at: '2026-11-24', cooked: '<p>Live thread content</p>', actions_summary: [] } as unknown as Post
    const topic = { id: 99, title: 'Desktop thread', views: 100, posts_count: 2, details: { can_create_post: true }, tags: ['science'] } as unknown as TopicView
    root.render(<QueryClientProvider client={client}><MemoryRouter><ReaderFrame op={op} topic={topic}><TopicHeader op={op} topic={topic} /></ReaderFrame></MemoryRouter></QueryClientProvider>)
    await until(() => host.querySelector('h1')?.textContent?.includes('Desktop thread'))
    const title = host.querySelector('h1')!
    check('Reader keeps the full 24 px topic title in the thread directly below the author', getComputedStyle(title).fontSize === '24px' && title.previousElementSibling?.textContent?.includes('kat') && !host.querySelector('header h1'))
    const prompt = Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'reader.writeComment')
    check('Desktop reply prompt measures 44 px', Math.round(prompt?.getBoundingClientRect().height ?? 0) === 44)
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'kat' })
    await new Promise(done => setTimeout(done, 20))
    prompt?.click()
    await until(() => host.querySelector('textarea'))
    check('Inline replies offer files, images, emoji and mentions in place', host.querySelectorAll('input[type=file]').length === 2 && host.querySelectorAll('[aria-label="chat.composer.emoji"], [aria-label="chat.composer.mention"]').length === 2)
    const quick = host.querySelector('textarea')!
    check('Inline replies keep native paste for plain text', !paste(quick, { text: 'Plain reply' }))
    check('Pasting a screenshot into the inline reply starts an upload', paste(quick, { image: true }))
    await until(() => quick.value.includes(screenshotMarkdown))
    check('The inline reply embeds the uploaded image using Markdown', quick.value.trim() === screenshotMarkdown)
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(quick, 'A quick reply')
    quick.dispatchEvent(new Event('input', { bubbles: true }))
    quick.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await until(() => sentReply)
    check('Inline Enter sends the typed reply to the v1 topic', sentReply)
    root.render(<QueryClientProvider client={client}><MemoryRouter><ReplyDock target={{ topicId: 99, topicTitle: 'Desktop thread' }} /></MemoryRouter></QueryClientProvider>)
    await until(() => host.querySelector('[aria-label="composer.editor.poll"]'))
    host.querySelector<HTMLButtonElement>('[aria-label="composer.editor.poll"]')!.click()
    await until(() => host.querySelector('[data-poll-step] textarea'))
    input(host.querySelector<HTMLTextAreaElement>('[data-poll-step] textarea')!, 'Morning\nEvening')
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'composer.poll.insert')!.click()
    await until(() => !host.querySelector('[data-poll-step]') && host.querySelector('textarea')?.value.includes('[/poll]'))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'composer.reply.send')!.click()
    await until(() => replyRaw?.includes('* Morning\n* Evening\n[/poll]'))
    check('Reply toolbar polls still insert and publish Markdown through the existing reply endpoint', true)
    const reply = host.querySelector('textarea')!
    check('A full reply uploads an image provided only as a clipboard item', paste(reply, { image: true, itemsOnly: true }))
    await until(() => reply.value.includes(screenshotMarkdown))
    check('Pasted images use the composer upload endpoint and retain their PNG bytes',
      uploads.length === 3 && uploads.every(request => request.uploadType === 'composer' && request.fileName === 'screenshot.png' && request.mimeType === 'image/png' &&
        new Uint8Array(request.data).length === imageBytes.length &&
        new Uint8Array(request.data).every((value, index) => value === imageBytes[index])))

    const profileLabels = {
      'zh-CN': ['主题', '评论', '收藏', '成就', '节点'],
      en: ['Topics', 'Comments', 'Saved', 'Achievements', 'Nodes']
    }
    root.render(<MemoryRouter><ProfileTabs username="kat" active="bookmarks" /></MemoryRouter>)
    for (const language of ['zh-CN', 'en'] as const) {
      i18next.addResourceBundle(language, 'translation', { profile: profileMessages[language] })
      await i18next.changeLanguage(language)
      await until(() => host.querySelector('nav')?.getAttribute('aria-label') === profileMessages[language].title)
      const tabs = Array.from(host.querySelectorAll('nav a'), a => a.textContent)
      check(`The five profile tabs are localized in ${language}`, tabs.join('|') === profileLabels[language].join('|'))
      check(`The localized Saved and Nodes tabs keep their profile destinations in ${language}`,
        host.querySelector('a[aria-current="page"]')?.getAttribute('href') === '/u/kat/bookmarks' &&
        host.querySelector('a[href="/u/kat/nodes"]')?.textContent === profileLabels[language][4])
    }
  } finally { root.unmount(); host.remove(); client.clear() }
  return passed
}
