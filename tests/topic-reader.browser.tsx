import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import i18next, { i18nReady } from '../src/renderer/src/i18n'
import { ErrorBoundary } from '../src/renderer/src/components/ErrorBoundary'
import { TopicPage } from '../src/renderer/src/features/reader/TopicPage'
import { ReferenceCards } from '../src/renderer/src/features/content/ReferenceCards'
import { useSignInDialog } from '../src/renderer/src/features/account/sign-in-store'
import { useActiveTopic } from '../src/renderer/src/features/reader/reader-store'
import { siteUrlToRoute } from '../src/renderer/src/lib/routes'
import { classifyHttpError } from '../src/main/api/errors'
import { fetchChildren } from '../src/renderer/src/features/reader/use-topic'
import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'

const topicId = 108532
const post = (number: number, parent = 1) => ({
  id: 1000 + number, post_number: number, author: number === 2 ? 'replyAuthor' : 'reader', author_id: number === 2 ? 2 : 1, author_avatar: '/avatar.png',
  html: '<p>Message body ' + number + '</p>' + (number === 2 ? '<a class="mention" href="/u/reader" data-hc="user:reader">@reader</a>' : ''), created_at: '2026-09-01T00:00:00Z',
  reply_to_post_number: number === 1 ? null : parent, version: 1, kind: 'post', upvotes: 3,
  downvotes: 1, viewer_vote: 0, viewer_bookmarked: false, replies: 0, reply_count: 0
})
const detail = { topic: { id: topicId, node_slug: 'test', title: 'API v1 topic', created_at: '2026-09-01T00:00:00Z',
  reply_count: 3, vote_score: 2, author: 'reader' }, permissions: { reply: false, moderate: false }, next_after: null }

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18next.changeLanguage('en')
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
  check('Legacy topic URL maps to the topic reader', siteUrlToRoute(new URL(`https://www.nodeloc.com/t/topic/${topicId}`)) === `/t/${topicId}`)

  check('Native custom feed URL retains its numeric ID', siteUrlToRoute(new URL('https://www.nodeloc.com/feeds/75')) === '/feeds/75')

  for (const scenario of ['nested', 'focused', 'merged', 'forbidden'] as const) {
    const requests: string[] = []
    const cardRequests: Array<{ kind: string; name: string; viewer: string | null; node?: string }> = []
    const crashes: unknown[] = []
    const originalError = console.error
    console.error = (...args) => { crashes.push(args) }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    const container = document.createElement('div')
    container.style.cssText = 'display:flex;width:100%;height:100vh'
    document.body.append(container)
    const root = createRoot(container)
    window.nodeloc = {
      auth: { getState: async () => ({ status: 'signedOut' }) },
      siteViews: { referenceCard: async (kind: string, name: string, viewer: string | null, node?: string) => {
        cardRequests.push({ kind, name, viewer, node })
        return '<div class="hc-user"><a class="hc-name" href="/u/' + name + '">' + name + '</a><a href="/login">Sign in to follow</a></div>'
      }, postOrigin: async (id: number, viewer: string | null) => {
        requests.push('post-origin:' + id + ':' + viewer)
        return scenario === 'nested' ? {id:77,state:'ok',title:'Source title',node_slug:'tech',author:'source'} : null
      }},
      realtime: { subscribe: async () => {}, unsubscribe: async () => {} },
      events: { onRealtime: () => () => {} },
      api: {
        request: async ({ path, query }: { path: string; query?: Record<string, unknown> }) => {
          requests.push(path)
          if (scenario === 'merged' && (path === '/api/v1/topics/10' || path.startsWith('/api/v1/topics/10/'))) {
            return { ok: false, error: classifyHttpError(404, new Headers(), JSON.stringify({
              error: { code: 'merged', message: 'Topic merged', merged_into: { topic_id: topicId, post_number: 7 } }
            })) }
          }
          if (path === '/api/v1/nodes') return { ok: true, data: { nodes: [] } }
          if (path === '/api/v1/report-reasons') return { ok: true, data: { reasons: [] } }
          if (path === '/api/v1/mobile/flags') return { ok: true, data: { flags: {} } }
          if (path === '/api/v1/emojis') return { ok: true, data: { emojis: {}, packs: [] } }
          if (path === '/api/v1/topics/' + topicId + '/related') return { ok: true, data: { topics: [] } }
          if (path === '/api/v1/topics/' + topicId + '/thread') {
            if (query?.parent === 2) {
              check('Expanding sends the last child floor', query.after === 4)
              return { ok: true, data: { posts: [post(2), post(7, 2)], next_after: 7 } }
            }
            if (scenario === 'forbidden') return { ok: false, error: { kind: 'forbidden', status: 403 } }
            if (query?.offset === 0) return { ok: true, data: { posts: [post(2), post(4, 2)], next_offset: 13 } }
            check('Next thread page uses the server offset', query?.offset === 13)
            return { ok: true, data: { posts: [post(9)] } }
          }
          if (path === '/api/v1/topics/' + topicId) {
            if (scenario === 'forbidden') return { ok: false, error: { kind: 'forbidden', status: 403 } }
            const n = Number(query?.after ?? 0) + 1
            return { ok: true, data: { ...detail, posts: [post(n)] } }
          }
          throw new Error(`Unexpected API request: ${path}`)
        }
      }
    } as unknown as typeof window.nodeloc
    try {
      const route = scenario === 'merged' ? '/t/10/3' : `/t/${topicId}${scenario === 'focused' ? '/2' : ''}`
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[route]}>
            <ErrorBoundary><Routes>
              <Route path="/t/:topicId/:postNumber?" element={<TopicPage />} />
              <Route path="/u/replyAuthor" element={<h1>replyAuthor’s profile</h1>} />
            </Routes><ReferenceCards /></ErrorBoundary>
          </MemoryRouter>
        </QueryClientProvider>
      )
      if (scenario === 'forbidden') {
        await until(() => Boolean(container.textContent?.includes(i18next.t('reader.signInRequired'))))
        check('A forbidden topic never requests a web origin card', !requests.some(path => path.startsWith('post-origin:')))
        check('Permission errors remain visible without flat fallback', !requests.some((path) => path.startsWith('/t/')))
      } else {
        await until(() => Boolean(container.querySelector('h1')) || Boolean(container.textContent?.includes(i18next.t('errors.viewCrashed'))))
        check(`${scenario}: reader renders without crashing`, Boolean(container.querySelector('h1')) && !container.textContent?.includes(i18next.t('errors.viewCrashed')))
        await until(() => useActiveTopic.getState().topic?.id === topicId)
        check(`${scenario}: opening post is available`, useActiveTopic.getState().op?.post_number === 1)
        check('Post HTML maps into the reader', useActiveTopic.getState().op?.cooked === '<p>Message body 1</p>')
        if (scenario === 'nested') {
          await until(() => container.querySelector('a[href="/t/77"]')?.textContent?.includes('Source title') === true)
          check('Direct links restore the web origin card using the current viewer', requests.includes('post-origin:' + topicId + ':null'))
          const children = await fetchChildren(topicId, 2, 4)
          check('Children exclude the repeated parent and preserve the server cursor', children.children.length === 1 && children.children[0].post_number === 7 && children.next === 7)
        }
        if (scenario === 'nested' || scenario === 'focused') {
          if (scenario === 'nested') await until(() => Boolean(container.querySelector('[data-depth] [data-post-number]')))
          const toolbarButton = (key: string) => container.querySelector<HTMLButtonElement>(`header button[aria-label="${i18next.t(key)}"]`)!
          const toggle = toolbarButton('reader.fullWidth')
          const scroller = container.querySelector<HTMLElement>('[data-virtuoso-scroller]')!
          const post = container.querySelector<HTMLElement>('[data-post-number="1"]')!
          const columnsMatch = (width: number) => [post.parentElement!, ...container.querySelectorAll<HTMLElement>('[data-depth]')].every(column => {
            const rect = column.getBoundingClientRect()
            const expectedLeft = scroller.getBoundingClientRect().left + (scroller.clientWidth - width) / 2
            return Math.abs(rect.width - width) <= 1 && Math.abs(rect.left - expectedLeft) <= 1
          })
          const fitsNarrowPanel = () => scroller.clientWidth <= 540 && scroller.scrollWidth <= scroller.clientWidth && columnsMatch(scroller.clientWidth)
          const savedWidth = () => JSON.parse(localStorage.getItem('nodeloc.reader-layout')!).state.fullWidth
          check(`${scenario}: the reading-width toggle is an icon in the topic toolbar`, toggle?.querySelector('svg'))
          if (scenario === 'nested') {
            check('Opening post and replies start centered in a 760px reading column',
              scroller.clientWidth > 900 && columnsMatch(760) && toggle.getAttribute('aria-pressed') === 'false')
            const more = toolbarButton('nav.more')
            check('The reader toolbar keeps its four direct actions', container.querySelectorAll('header button').length === 4)
            more.click()
            await until(() => Boolean(container.querySelector('[role="menu"]')))
            check('Bookmark remains available in the topic actions menu',
              container.querySelector('[role="menu"]')!.textContent?.includes(i18next.t('interactions.bookmark.add')))
            more.click()
            toggle.click()
            await until(() => toggle.getAttribute('aria-pressed') === 'true')
            check('Full width expands both the opening post and replies to the available reader width', columnsMatch(scroller.clientWidth))
            check('The full-width selection is saved in the device reader settings', savedWidth() === true)
            toolbarButton('reader.showInfo').click()
            await until(() => Boolean(container.querySelector('aside')))
            check('Full width fits beside the topic details pane', scroller.clientWidth < container.clientWidth && columnsMatch(scroller.clientWidth))
            toolbarButton('reader.hideInfo').click()
            await until(() => !container.querySelector('aside'))
            container.style.width = '540px'
            check('A narrow split reader keeps full-width posts and replies inside the panel', fitsNarrowPanel())
          } else {
            check('Opening a focused floor keeps the full-width preference',
              toggle.getAttribute('aria-pressed') === 'true' && columnsMatch(scroller.clientWidth))
            toggle.click()
            await until(() => toggle.getAttribute('aria-pressed') === 'false')
            check('Switching back restores and saves the default reading width', columnsMatch(760) && savedWidth() === false)
            container.style.width = '540px'
            check('Default width also fits a narrow reader panel', fitsNarrowPanel())
          }
        }
        if (scenario === 'merged') await until(() => Boolean(client.getQueryData(['topic', topicId, 'context', 7])))
        if (scenario === 'nested') {
          const op = container.querySelector<HTMLAnchorElement>('[data-user-avatar="reader"]')!
          const reply = container.querySelector<HTMLAnchorElement>('#post-2 [data-user-avatar="replyAuthor"]')!
          const mention = container.querySelector<HTMLAnchorElement>('#post-2 a.mention[data-reference-name="reader"]')!
          const card = () => document.querySelector<HTMLElement>('.reference-card[role="dialog"][data-kind="user"]')
          const displays = (name: string) => card()?.querySelector('.hc-name')?.textContent === name
          const pointer = (el: Element, type: 'pointerover' | 'pointerout', relatedTarget?: Element | null) =>
            el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', relatedTarget }))
          check('Both author avatars are keyboard-reachable links to their own native profiles',
            [op, reply].every(anchor => anchor?.matches('a[href][aria-haspopup="dialog"]') && anchor.tabIndex === 0 &&
              anchor.getAttribute('aria-label') === '@' + anchor.dataset.userAvatar && anchor.getAttribute('href') === '/u/' + anchor.dataset.userAvatar))
          pointer(op, 'pointerover')
          await until(() => displays('reader'))
          check('Hovering the opening author’s avatar opens the user preview in this topic’s node',
            card()!.offsetWidth === 376 && cardRequests.some(c => c.kind === 'user' && c.name === 'reader' && c.viewer === null && c.node === 'test'))
          pointer(op, 'pointerout', card())
          pointer(card()!, 'pointerover', op)
          await new Promise(resolve => setTimeout(resolve, 350))
          card()!.querySelector<HTMLAnchorElement>('a[href$="/login"]')!.click()
          await until(() => useSignInDialog.getState().open && !card())
          check('A visitor can move from an author avatar to its card and activate a card action', true)
          useSignInDialog.getState().hide()
          pointer(mention, 'pointerover')
          await until(() => displays('reader'))
          check('A user mention and that author’s avatar share a preview and cached request',
            cardRequests.filter(c => c.name === 'reader').length === 1 && document.querySelectorAll('.reference-card').length === 1)
          pointer(mention, 'pointerout', document.body)
          await until(() => !card())
          pointer(reply, 'pointerover')
          await until(() => displays('replyAuthor'))
          pointer(reply, 'pointerout', document.body)
          await until(() => !card())
          check('Hovering a reply avatar opens that author’s card and leaving dismisses it', true)
          reply.focus()
          if (!document.hasFocus()) reply.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
          await until(() => displays('replyAuthor'))
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
          check('Tab moves keyboard focus from the reply avatar into its user card', card()!.contains(document.activeElement))
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
          await until(() => !card())
          check('Escape returns keyboard focus to the reply avatar', document.activeElement === reply)
          reply.click()
          await until(() => container.querySelector('h1')?.textContent === 'replyAuthor’s profile')
          check('Clicking an avatar goes to the native profile and leaves no legacy profile dialog', !document.querySelector('[role="dialog"]'))
        }
        if (scenario === 'merged') check('A merged topic opens the target floor without reloading the old thread', !requests.includes('/api/v1/topics/10/thread'))
        if (scenario === 'focused') check('Current web topic links retain the focused floor', siteUrlToRoute(new URL('https://www.nodeloc.com/t/' + topicId + '?post=2')) === '/t/' + topicId + '/2')
      }
      check(`${scenario}: no React render exceptions`, crashes.length === 0)
    } finally {
      root.unmount()
      client.clear()
      container.remove()
      useActiveTopic.getState().clear(topicId)
      console.error = originalError
    }
  }
  return passed
}
