import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router'
import { VirtuosoMockContext } from 'react-virtuoso'
import { SITE_ORIGIN } from '../src/shared/site'
import type { ApiRequest } from '../src/shared/api'
import type { AuthState } from '../src/shared/bridge'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'
import { AUTH_STATE_KEY } from '../src/renderer/src/features/account/use-session'
import { FeedPage } from '../src/renderer/src/features/feed/FeedPage'
import { FollowingPeoplePage } from '../src/renderer/src/features/feed/FollowingPeoplePage'
import { newestFeedPage } from '../src/renderer/src/features/feed/custom-feed-newest'
import { SearchPage } from '../src/renderer/src/features/search/SearchPage'
import { matchesNotificationTab } from '../src/renderer/src/features/inbox/use-notifications'
import { notificationTarget } from '../src/renderer/src/features/inbox/notification-display'
import { SiteResources } from '../src/renderer/src/layout/SiteResources'
import { NodeRail } from '../src/renderer/src/layout/NodeRail'
import { SidebarSection } from '../src/renderer/src/layout/SidebarNav'
import { CHANNELS_KEY } from '../src/renderer/src/features/chat/chat-api'
import { siteUrlToRoute } from '../src/renderer/src/lib/routes'
import i18n, { i18nReady } from '../src/renderer/src/i18n'

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18n.changeLanguage('zh-CN')
  const reports: string[] = []
  const check = (label: string, valid: boolean): void => {
    if (!valid) throw Error(label)
    reports.push(label)
  }
  const until = async (label: string, valid: () => boolean) => {
    for (let i = 0; i < 120 && !valid(); i++) await new Promise(resolve => setTimeout(resolve, 15))
    check(label, valid())
  }
  const route = (path: string) => siteUrlToRoute(new URL(path, SITE_ORIGIN))
  check('A website bookmark folder deep link opens the same desktop folder', route('/bookmarks?folder=42') === '/feed/bookmarks?folder=42')
  check('Search links retain type, scope and sort', route('/search?q=test&type=topics&node=craft&sort=new') === '/search?q=test&sort=new&node=craft&scope=topics')
  const calls: ApiRequest[] = []
  const opened: string[] = []
  const makeTopic = (id: number, replies = 0) => ({ id, title: 'Topic ' + id, node_slug: 'my-node', node_name: 'My node', author: 'alice', created_at: new Date(2026, 1, id).toISOString(), reply_count: replies })
  let auth: AuthState = { status: 'signedIn', username: 'alice' }
  const relationship = (slug: string) => ({ slug, name: slug + ' node', color: '00845a', member_count: 3 })
  let finishBobNodes!: () => void
  const bobNodes = new Promise<void>(resolve => { finishBobNodes = resolve })
  window.nodeloc = {
    api: { request: async (request: ApiRequest) => {
      calls.push(request)
      const query = request.query ?? {}
      let data: unknown = {}
      if (request.path === '/api/v1/topics') {
        if (query.node) {
          const ids = Array.from({ length: 34 }, (_, i) => i + 1).filter(id => id % 2 === (query.node === 'first' ? 1 : 0)).reverse()
          const split = query.cursor ? ids.slice(10) : ids.slice(0, 10)
          data = { topics: split.map(makeTopic), next_cursor: query.cursor ? null : 'more' }
        } else if (query.cursor === 'last') {
          data = { topics: [makeTopic(10), makeTopic(20, 4)], next_cursor: null }
        } else if (query.cursor === 'next') {
          data = { topics: [makeTopic(11), makeTopic(21, 5)], next_cursor: 'last' }
        } else {
          data = { topics: [makeTopic(12, 6), { ...makeTopic(22), reply_count: undefined }], next_cursor: 'next' }
        }
      } else if (request.path === '/api/v1/me/settings') data = { settings: { home_sort: 'fresh', topic_list_load: 'page', feed_view: 'compact' } }
      else if (request.path === '/api/v1/me/nodes') {
        const viewer = auth.username
        if (viewer === 'offline-member') return { ok: false, error: { kind: 'offline' } }
        if (viewer === 'bob') await bobNodes
        const frequent = viewer === 'alice' ? ['one', 'two'] : viewer === 'bob' ? ['bob-only'] : []
        data = { joined: [relationship('only-joined')], favorites: [relationship('favorite')], muted: [], frequent: frequent.map(relationship) }
      } else if (request.path === '/api/v1/nodes/recommended') data = { nodes: [{ ...relationship('only-recommended'), id: 3 }] }
      else if (request.path === '/api/v1/users/alice/following') data = { users: [{ username: 'river', avatar: null, since: '2026-01-01' }] }
      else if (request.path === '/api/v1/search') data = { users: [], tags: [], topics: [], posts: [],
        nodes: [{ slug: 'off-catalog', name: '深海节点', color: '667788', description: 'Description', member_count: 16 }], has_more: false }
      else if (request.path === '/api/v1/me') data = { user: { id: 1, username: 'alice', role: 'user', trust_level: 1 } }
      else if (request.path === '/api/v1/me/permissions') data = { permissions: [], limits: {} }
      else if (request.path === '/api/v1/feed/personal') data = { topics: [] }
      return { ok: true, status: 200, data }
    } },
    auth: { getState: async () => auth },
    browser: { open: async (url: string) => { opened.push(url) } }
  } as unknown as typeof window.nodeloc
  const notice = { id: 1, read: false, kind: 'system', created_at: '2026-11-28', data: { pref: 'bookmark', path: '/bookmarks' } }
  check('Save reminders use the likes and saves tab and open native bookmarks', matchesNotificationTab(notice, 'vote') &&
    !matchesNotificationTab(notice, 'system') && notificationTarget(notice).route === '/feed/bookmarks')
  check('Node notices include real review events and exclude person follows', matchesNotificationTab({ ...notice, kind: 'moderation', data: { node: 'club' } }, 'follow') &&
    !matchesNotificationTab({ ...notice, kind: 'follow' }, 'follow'))
  check('Join requests open native member management and website-only sections keep their anchors', siteUrlToRoute(new URL(SITE_ORIGIN + '/n/dev/manage#requests')) === '/n/dev/mod/members' &&
    siteUrlToRoute(new URL(SITE_ORIGIN + '/n/dev/manage#restricted')) === null)
  const first = await newestFeedPage(['first', 'second'])
  const second = await newestFeedPage(['first', 'second'], first.streams)
  check('Newest custom feed merges node cursors in publication order with no repeated or skipped topics',
    [...first.topics, ...second.topics].map(item => item.id).join() === Array.from({ length: 34 }, (_, i) => 34 - i).join() && !second.streams)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, auth)
  client.setQueryData(SITE_QUERY_KEY, { categories: [], post_action_types: [], notification_types: {}, trust_levels: {} })
  const host = document.createElement('div')
  host.style.cssText = 'width:100%; height:650px;display:flex'
  document.body.append(host)
  let renderError: unknown
  const root = createRoot(host, { onUncaughtError: error => { renderError = error } })
  let go: NavigateFunction
  function Screens() {
    go = useNavigate()
    const { search } = useLocation()
    const home = <VirtuosoMockContext.Provider value={{ viewportHeight: 500, itemHeight: 90 }}>
      <FeedPage />
    </VirtuosoMockContext.Provider>
    return <Routes>
      <Route path="/" element={home} />
      <Route path="/feed/:filter" element={home} />
      <Route path="/resources" element={<SiteResources />} />
      <Route path="/rail" element={<><NodeRail /><SidebarSection title="Group"><button>Child</button></SidebarSection></>} />
      <Route path="/following/people" element={<FollowingPeoplePage />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/site" element={<output>{new URLSearchParams(search).get('path')}</output>} />
    </Routes>
  }
  try {
    root.render(<QueryClientProvider client={client}><MemoryRouter><Screens /></MemoryRouter></QueryClientProvider>)
    await until('The default homepage uses the account sort and paginated loading', () =>
      calls.some(c => c.path === '/api/v1/topics' && !c.query?.node && c.query?.sort === 'fresh') && !!host.querySelector('[aria-label=分页]'))
    await until('Feed topics retain their node link when the node directory is unavailable', () => !!host.querySelector('a[href="/n/my-node"]'))
    const pager = () => host.querySelector('[aria-label=分页]')!
    const buttons = () => Array.from(pager().querySelectorAll('button'))
    buttons()[1].click()
    await until('Next uses the server cursor', () => pager().querySelector('span')?.textContent === '2' && !buttons()[1].disabled)
    buttons()[1].click()
    await until('The last page disables Next', () => pager().querySelector('span')?.textContent === '3' && buttons()[1].disabled)
    const count = calls.length
    buttons()[0].click()
    await until('Previous returns to the cached second page', () => pager().querySelector('span')?.textContent === '2')
    buttons()[0].click()
    await until('Previous returns to the cached first page', () => pager().querySelector('span')?.textContent === '1' && buttons()[0].disabled)
    check('Changing back pages sends no new list request', !calls.slice(count).some(c => c.path === '/api/v1/topics'))
    const newest = host.querySelector<HTMLAnchorElement>('a[href="/feed/new"]')
    const unanswered = host.querySelector<HTMLAnchorElement>('a[href="/feed/unanswered"]')
    const hasTopic = (id: number) => !!host.querySelector(`[data-topic-id="${id}"]`)
    check('Home links to 最新发布 and 没人回 alongside the existing views',
      newest?.textContent === '最新发布' && unanswered?.textContent === '没人回' &&
      newest.parentElement === unanswered.parentElement && !!newest.parentElement?.querySelector('a[href="/feed/latest"]'))
    host.querySelector<HTMLAnchorElement>('a[href="/feed/latest"]')!.click()
    await until('Latest replies stays distinct from the publication order', () =>
      !!host.querySelector('a[href="/feed/latest"][aria-current="page"]') &&
      calls.some(c => c.path === '/api/v1/topics' && !c.query?.node && !c.query?.sort))
    host.querySelector<HTMLAnchorElement>('a[href="/feed/new"]')!.click()
    await until('Latest posts selects the published-order homepage', () =>
      !!host.querySelector('a[href="/feed/new"][aria-current="page"]') && hasTopic(12))
    const beforeUnanswered = calls.length
    host.querySelector<HTMLAnchorElement>('a[href="/feed/unanswered"]')!.click()
    await until('Unanswered skips a page with only replied and unknown-count topics', () =>
      !!host.querySelector('a[href="/feed/unanswered"][aria-current="page"]') && hasTopic(11) &&
      !hasTopic(12) && !hasTopic(21) && !hasTopic(22))
    const unansweredCalls = () => calls.slice(beforeUnanswered).filter(call => call.path === '/api/v1/topics')
    check('Unanswered keeps publication ordering while scanning with the returned cursor',
      unansweredCalls().some(call => call.query?.sort === 'fresh' && !call.query.cursor) &&
      unansweredCalls().some(call => call.query?.sort === 'fresh' && call.query.cursor === 'next'))
    buttons()[1].click()
    await until('The next Unanswered page still contains only topics with zero replies', () =>
      hasTopic(10) && !hasTopic(20) && buttons()[1].disabled &&
      unansweredCalls().some(call => call.query?.sort === 'fresh' && call.query.cursor === 'last'))
    go!('/feed/hot')
    await until('The hot view keeps the home filters above its time controls', () =>
      !!host.querySelector('a[href="/feed/hot"][aria-current="page"]') &&
      !!host.querySelector('a[href="/feed/unanswered"]') &&
      Array.from(host.querySelectorAll('button[aria-pressed="true"]')).some(button => button.textContent === '本周'))
    go!('/following/people')
    await until('Following people opens real member profiles', () => !!host.querySelector('a[href="/u/river"]'))
    go!('/resources')
    await until('Web resource menu uses the website order and canonical links', () => Array.from(host.querySelectorAll('a')).map(a => new URL(a.href).pathname).join()
      === '/about,/faq,/permissions,/guidelines,/tos,/privacy,/promotion,/oauth/apps,/pay/apps,/merchants')
    host.querySelector<HTMLAnchorElement>('a[href$="/faq"]')!.click()
    await until('FAQ opens inside the current desktop window', () => host.querySelector('output')?.textContent === '/faq' && !opened.length)
    go!('/search?q=深海&scope=nodes')
    await until('Node search includes API matches outside the cached directory', () => !!host.querySelector('a[href="/n/off-catalog"]'))
    check('The desktop search menu matches the five design tabs', Array.from(host.querySelectorAll('[role=tab]')).map(x => x.textContent).join() === '主题,评论,节点,用户,标签')
    ;(host.querySelector('[role=tab]') as HTMLElement).click()
    await until('Topic search exposes the scope, time and sort controls', () => host.querySelectorAll('select').length === 3)
    localStorage.setItem('layout.nodeOrder.alice', '["two","one"]')
    client.setQueryData(CHANNELS_KEY, {publicChannels:[], directChannels:[]})
    const nodeLinks = () => Array.from(host.querySelectorAll('nav a[href^="/n/"]')).map(link => link.getAttribute('href'))
    go!('/rail')
    await until('The first node rail link opens Home and uses the house icon', () => {
      const home = host.querySelector('nav a')
      return home?.getAttribute('href') === '/' && home.getAttribute('aria-label') === '首页' &&
        !!home.querySelector('svg.lucide-house')
    })
    await until('The home rail shows only frequent nodes in server order, including nodes outside the directory', () =>
      nodeLinks().join() === '/n/one,/n/two' && calls.some(call => call.path === '/api/v1/me/nodes' && call.expectedUsername === 'alice'))
    check('The rail uses the node name supplied with the account’s frequent list', host.querySelector('a[href="/n/one"]')?.getAttribute('aria-label') === 'one node')
    await until('Frequent nodes expose their keyboard reorder shortcut', () => !!host.querySelector('a[href="/n/two"][aria-keyshortcuts]'))
    const secondNode = host.querySelector<HTMLAnchorElement>('a[href="/n/two"]')!
    secondNode.focus()
    secondNode.dispatchEvent(new KeyboardEvent('keydown',{ key:'ArrowUp', altKey:true, shiftKey:true, bubbles:true, cancelable:true }))
    await until('Keyboard reordering moves the node and persists the account order', () =>
      host.querySelector('a[aria-keyshortcuts]') === secondNode && localStorage.getItem('layout.frequentNodeOrder.alice') === '["two","one"]')
    const group = host.querySelector<HTMLButtonElement>('h2 button[aria-controls]')!
    group.click()
    await until('A sidebar group can be folded', () => group.getAttribute('aria-expanded') === 'false' && !!host.querySelector('[hidden] button'))
    group.click()
    await until('Reopening the group restores the menu entry', () => group.getAttribute('aria-expanded') === 'true' && !host.querySelector('[hidden] button'))
    const switchTo = (username?: string) => {
      auth = username ? { status: 'signedIn', username } : { status: 'signedOut' }
      client.setQueryData(AUTH_STATE_KEY, auth)
    }
    switchTo('bob')
    await until('Switching accounts hides the first account’s nodes while the second account loads', () =>
      nodeLinks().length === 0 && calls.some(call => call.path === '/api/v1/me/nodes' && call.expectedUsername === 'bob'))
    finishBobNodes()
    await until('The second account receives its own frequent list', () => nodeLinks().join() === '/n/bob-only')
    switchTo('new-member')
    await until('An empty frequent list stays empty even when the account has joined nodes', () =>
      calls.some(call => call.path === '/api/v1/me/nodes' && call.expectedUsername === 'new-member') && nodeLinks().length === 0 &&
      client.isFetching() === 0)
    switchTo('offline-member')
    await until('A failed frequent-list request does not substitute public recommendations', () =>
      calls.some(call => call.path === '/api/v1/me/nodes' && call.expectedUsername === 'offline-member') &&
      client.isFetching() === 0 && nodeLinks().length === 0)
    switchTo('alice')
    await until('Returning to the account restores its own reordered frequent list', () => nodeLinks().join() === '/n/two,/n/one')
    const callsBeforeSignOut = calls.length
    switchTo()
    await until('Signing out removes personal rail nodes and skips the account-only endpoint', () => nodeLinks().length === 0 &&
      !host.querySelector('a[href="/chat"]') && !calls.slice(callsBeforeSignOut).some(call => call.path === '/api/v1/me/nodes'))
    if (renderError) throw renderError
    return reports
  } finally { root.unmount(); client.clear(); host.remove() }
}
