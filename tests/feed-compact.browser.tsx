import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { MemoryRouter, useLocation } from 'react-router'
import type { BasicUser, Category, TopicListItem } from '../src/renderer/src/api/types'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'
import { AUTH_STATE_KEY, CURRENT_USER_KEY } from '../src/renderer/src/features/account/use-session'
import { TopicItem } from '../src/renderer/src/features/feed/TopicItem'
import { feedSource } from '../src/renderer/src/features/feed/topic-list-source'
import { useTopicList } from '../src/renderer/src/features/feed/use-topic-list'
import { ToastHost } from '../src/renderer/src/components/ToastHost'
import { useBookmarkToggle } from '../src/renderer/src/features/interactions/use-bookmark'

const pixel = (label: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Ctitle%3E${label}%3C/title%3E%3C/svg%3E`

import { runDeskFeedTests } from './desk-feeds.browser'

export async function runTests(): Promise<string[]> {
  await i18next.use(initReactI18next).init({ lng: 'zh-CN', resources: { 'zh-CN': { translation: {} } }, initImmediate: false })
  const passed: string[] = []
  const check = (name: string, condition: unknown): void => {
    if (!condition) throw new Error(name)
    passed.push(name)
  }
  const until = async (condition: () => boolean): Promise<void> => {
    const deadline = Date.now() + 4000
    while (!condition()) {
      if (Date.now() > deadline) throw new Error(`Timed out: ${document.body.textContent}`)
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  const requests: string[] = []
  let secondBookmarked = true
  const calls: Array<{ path: string; method?: string; json?: { username?: string; reason?: string } }> = []
  window.nodeloc = {
    api: {
      request: async (request: { path: string; method?: string; query?: { offset?: number }; json?: { username?: string; reason?: string } }) => {
        const { path } = request
        requests.push(path)
        calls.push(request)
        if (path === '/api/v1/saved') {
          const saved = { topic_id: 123, topic_title: 'One saved topic', author: 'alice', excerpt: 'Saved reply', created_at: '2026-11-01T00:00:00Z', node_slug: 'owned', alive: true, reachable: true }
          const first = { ...saved, id: 42, post_number: 3, post_id: 389 }
          const second = { ...saved, id: 53, post_number: 8, post_id: 390 }
          return { ok: true, status: 200, data: request.query?.offset
            ? { bookmarks: [first, second], next_offset: null }
            : { bookmarks: [first], next_offset: secondBookmarked ? 1 : null } }
        }
        if (path === '/api/v1/bookmarks') return { ok: true, status: 200, data: { bookmarks: [{ id: 53, post_id: 390 }] } }
        if (path === '/api/v1/bookmarks/remove') {
          secondBookmarked = false
          return { ok: true, status: 200, data: { removed: [{ post_id: 390, folder_id: 8, note: 'my note', created_at: '2026-11-01T00:00:00Z' }] } }
        }
        if (path === '/api/v1/bookmarks/restore') {
          secondBookmarked = true
          return { ok: true, status: 200, data: { restored: 1 } }
        }
        if (path === '/api/v1/posts/390/bookmark') {
          secondBookmarked = request.method === 'PUT'
          return { ok: true, status: 204, data: null }
        }
        if (path === '/api/v1/users/alice') {
          return {
            ok: true,
            status: 200,
            data: {
              user: {
                id: 1,
                username: 'alice',
                name: 'Alice Example',
                avatar_url: pixel('profile-avatar'),
                created_at: '2025-01-01T00:00:00Z',
                trust_level: 2,
                role: 'user', tier_name: 'Gold', viewer_following: true, viewer_blocked: false,
                can_message: true, follower_count: 0, following_count: 2, owned_nodes: [],
                bio_html: '<p>Profile card fixture</p>'
              }
            }
          }
        }
        if (path === '/api/v1/users/alice/block') return { ok: true, status: 200, data: { success: true } }
        if (path === '/api/v1/me/nodes') {
          return {
            ok: true,
            status: 200,
            data: {
              joined: [{ name: 'Owned Node', slug: 'owned', color: '948C6B' }]
            }
          }
        }
        if (path === '/api/v1/nodes/owned/invitees') {
          return { ok: true, status: 200, data: { invited: true, existing: false } }
        }
        if (path === '/api/v1/posts/321/reports') return { ok: true, status: 200, data: { success: true } }
        if (path === '/api/v1/me/permissions') return { ok: true, status: 200, data: { permissions: [], limits: {} } }
        if (path === '/api/v1/points') return { ok: true, status: 200, data: { balance: 10 } }
        throw new Error(`Unexpected API request: ${path}`)
      }
    }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'owner' })
  client.setQueryData([...CURRENT_USER_KEY, 'owner'], {
    id: 9,
    username: 'owner',
    avatar_template: '',
    trust_level: 4,
    admin: false,
    moderator: false,
    unread_notifications: 0,
    unread_high_priority_notifications: 0
  })
  client.setQueryData(SITE_QUERY_KEY, {
    categories: [],
    notification_types: {},
    post_action_types: [],
    trust_levels: {},
    topic_flag_types: [{ id: 4, name_key: 'spam', name: 'Report fixture', description: 'Report this topic', is_flag: true, enabled: true }]
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const topic = {
    id: 123,
    op_post_id: 321,
    title: 'Compact row fixture',
    slug: 'topic',
    posts_count: 2,
    reply_count: 1,
    like_count: 0,
    views: 10,
    created_at: '2026-09-13T00:00:00Z',
    category_id: 83
  } satisfies TopicListItem
  const category = {
    id: 83,
    name: '杂谈',
    slug: 'chit-chat',
    color: '948C6B',
    topic_count: 1,
    post_count: 2,
    uploaded_logo: { id: 1, url: pixel('node-logo') }
  } satisfies Category
  const author = {
    id: 1,
    username: 'alice',
    avatar_template: pixel('large-avatar')
  } satisfies BasicUser

  function SavedRows() {
    const list = useTopicList(feedSource('bookmarks'))
    const toggle = useBookmarkToggle()
    const { pathname } = useLocation()
    return <>
      <output>{pathname}</output>
      {list.topics.map(item => <TopicItem key={item.bookmark?.id} mode="compact" topic={item} />)}
      <button id="more-saved" onClick={() => void list.fetchNextPage()} />
      <button id="unsave-reply" onClick={() => void toggle(390, true)} />
    </>
  }

  try {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TopicItem mode="compact" topic={topic} category={category} author={author} />
        </MemoryRouter>
      </QueryClientProvider>
    )
    await new Promise((resolve) => setTimeout(resolve, 50))
    const avatarButton = container.querySelector<HTMLButtonElement>('article > button[data-user-avatar="alice"]')
    const largeAvatar = avatarButton?.querySelector<HTMLImageElement>('img')
    const authorLink = container.querySelector<HTMLAnchorElement>('a[href="/u/alice"]')
    check('Compact row renders the large author avatar', Boolean(largeAvatar))
    check('Compact row keeps the 36px author avatar', largeAvatar?.style.width === '36px')
    check('Compact avatar is a modal trigger instead of a profile link', avatarButton?.getAttribute('aria-haspopup') === 'dialog')
    check('Compact metadata keeps the author name', authorLink?.textContent?.trim() === 'alice')
    check('Compact metadata omits the small author avatar', !authorLink?.querySelector('img'))

    avatarButton!.click()
    await until(() => Boolean(document.body.querySelector('[data-user-card="alice"]')))
    await until(() => document.body.textContent?.includes('Alice Example') ?? false)
    await until(() => Boolean(document.body.querySelector('[data-dialog-position="anchored"][data-positioned]')))
    const profileDialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    check('Avatar click opens the user profile modal', Boolean(profileDialog))
    check('Profile modal opens beside its avatar instead of in the centre', profileDialog?.dataset.dialogPosition === 'anchored' && Boolean(profileDialog.style.left))
    check('Profile modal requests and renders the v1 profile', requests.includes('/api/v1/users/alice') && document.body.textContent?.includes('Profile card fixture'))
    check('Profile modal removes the outer dialog frame', profileDialog?.dataset.dialogVariant === 'bare' && !profileDialog.querySelector('header, footer'))
    document.body.querySelector<HTMLButtonElement>('button[aria-label="profile.moreActions"]')!.click()
    await until(() => Boolean(document.body.querySelector('[role="menu"]')))
    const menu = document.body.querySelector('[role="menu"]')
    check('Profile card puts actions in the top-right menu', Boolean(menu))
    check('Profile menu contains block and report', menu?.textContent?.includes('profile.screen.action') && menu.textContent.includes('profile.report'))
    check('Profile menu contains full profile and node invite', menu?.textContent?.includes('profile.viewFullProfile') && menu.textContent.includes('profile.invite.action'))

    const menuItem = (label: string): HTMLButtonElement | undefined =>
      Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="menu"] button')).find((button) => button.textContent?.includes(label))
    menuItem('profile.screen.action')!.click()
    await until(() => document.body.textContent?.includes('profile.screen.title') ?? false)
    const blockOption = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((button) => button.textContent?.includes('profile.screen.levels.ignore.label'))!
    blockOption.click()
    await until(() => blockOption.getAttribute('aria-checked') === 'true')
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('profile.screen.save'))!.click()
    await until(() => requests.includes('/api/v1/users/alice/block'))
    const screenCall = calls.find((call) => call.path === '/api/v1/users/alice/block')
    check('Block saves through the v1 user block endpoint', screenCall?.method === 'PUT' && !screenCall.json)

    document.body.querySelector<HTMLButtonElement>('button[aria-label="profile.moreActions"]')!.click()
    await until(() => Boolean(document.body.querySelector('[role="menu"]')))
    menuItem('profile.invite.action')!.click()
    await until(() => requests.includes('/api/v1/me/nodes'))
    await until(() => Boolean(Array.from(document.body.querySelectorAll('[role="radio"]')).find(node => node.textContent?.includes('Owned Node'))))
    const nodeOption = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((button) => button.textContent?.includes('Owned Node'))!
    nodeOption.click()
    await until(() => nodeOption.getAttribute('aria-checked') === 'true')
    const inviteDialog = Array.from(document.body.querySelectorAll<HTMLElement>('[role="dialog"]')).find((dialog) => dialog.textContent?.includes('profile.invite.title'))!
    Array.from(inviteDialog.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('profile.invite.action'))!.click()
    await until(() => requests.includes('/api/v1/nodes/owned/invitees'))
    check('Node invite submits the selected node and username', calls.some((call) =>
      call.path === '/api/v1/nodes/owned/invitees' && call.method === 'POST' && call.json?.username === 'alice'
    ))

    document.body.querySelector<HTMLButtonElement>('button[aria-label="profile.moreActions"]')!.click()
    await until(() => Boolean(document.body.querySelector('[role="menu"]')))
    menuItem('profile.report')!.click()
    await until(() => document.body.textContent?.includes('interactions.flag.topicTitle') ?? false)
    const reportOption = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="radio"]')).find((button) => button.textContent?.includes('Report fixture'))!
    reportOption.click()
    await until(() => reportOption.getAttribute('aria-checked') === 'true')
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('interactions.flag.submit'))!.click()
    await until(() => requests.includes('/api/v1/posts/321/reports'))
    check('Report uses the native flag endpoint for the avatar context', calls.some((call) => call.path === '/api/v1/posts/321/reports' && call.method === 'POST' && call.json?.reason === 'spam'))

    const node = container.querySelector<HTMLAnchorElement>('a[href="/n/chit-chat"]')
    check('Node metadata uses the node route', Boolean(node))
    check('Node metadata displays n/slug', node?.textContent?.trim() === 'n/chit-chat')
    check('Node metadata does not display the node name', !node?.textContent?.includes('杂谈'))
    check('Node metadata renders the uploaded logo', Boolean(node?.querySelector('picture img')))

    root.render(<QueryClientProvider client={client}><MemoryRouter><SavedRows /><ToastHost /></MemoryRouter></QueryClientProvider>)
    await until(() => Boolean(container.querySelector('a[href="/t/123/3"]')))
    container.querySelector<HTMLButtonElement>('#more-saved')!.click()
    await until(() => Boolean(container.querySelector('a[href="/t/123/8"]')))
    const rows = container.querySelectorAll<HTMLElement>('article')
    check('Two bookmarks from one topic retain distinct floors across overlapping pages', rows.length === 2 && rows[0].querySelector('a[href="/t/123/3"]') && rows[1].querySelector('a[href="/t/123/8"]'))
    rows[1].click()
    await until(() => container.querySelector('output')?.textContent === '/t/123/8')
    check('Clicking the saved row opens the bookmarked reply', true)
    rows[0].querySelector<HTMLAnchorElement>('a[href="/t/123/3"]')!.click()
    await until(() => container.querySelector('output')?.textContent === '/t/123/3')
    check('Clicking the title opens its own bookmarked reply', true)
    container.querySelector<HTMLButtonElement>('#unsave-reply')!.click()
    await until(() => container.querySelectorAll('article').length === 1)
    check('Removing a bookmark refreshes the saved list and retains its other reply', !secondBookmarked && container.querySelector('a[href="/t/123/3"]'))
    container.querySelector<HTMLButtonElement>('[role="status"] button')!.click()
    await until(() => secondBookmarked && calls.some(c => c.path === '/api/v1/bookmarks/restore'))
    const restored = calls.find(c => c.path === '/api/v1/bookmarks/restore')?.json as { items?: { post_id: number; folder_id: number; note: string }[] }
    check('Undo restores the saved reply, folder and note together', restored.items?.[0].post_id === 390 && restored.items[0].folder_id === 8 && restored.items[0].note === 'my note')
  } finally {
    root.unmount()
    client.clear()
    container.remove()
  }
  passed.push(...await runDeskFeedTests())
  return passed
}
