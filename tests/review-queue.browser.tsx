import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router'
import type { ApiRequest } from '../src/shared/api'
import type { AdminMountRequest, AuthState, SiteMountRequest } from '../src/shared/bridge'
import { SITE_ORIGIN } from '../src/shared/site'
import { AUTH_STATE_KEY } from '../src/renderer/src/features/account/use-session'
import { InboxPage } from '../src/renderer/src/features/inbox/InboxPage'
import { PostContent } from '../src/renderer/src/features/content/PostContent'
import { AdminPage } from '../src/renderer/src/features/node-mod/AdminPage'
import { NodeModPage } from '../src/renderer/src/features/node-mod/NodeModPage'
import { SiteReviewPage } from '../src/renderer/src/features/node-mod/SiteReviewPage'
import i18n, { i18nReady } from '../src/renderer/src/i18n'
import { HomeSidebar } from '../src/renderer/src/layout/HomeSidebar'
import { SitePage } from '../src/renderer/src/layout/SitePage'
import { TitleBar } from '../src/renderer/src/layout/TitleBar'
import { UserBar } from '../src/renderer/src/layout/UserBar'
import { paths, siteUrlToRoute } from '../src/renderer/src/lib/routes'
import { verifyDecisions } from './site-review-decisions'

const siteQueue = '/api/v1/admin/review'
const nodeQueue = '/api/v1/nodes/science/review'
const siteNotice = '有新的全站审核项目'
const nodeNotice = '节点内容等待审核'
const makeNotice = (id: number, title: string, path: string) => ({
  id, kind: 'moderation', read: true, created_at: '2026-11-28T10:00:00Z', data: { title, path }
})
const siteItem = {
  id: 22, status: 'pending', kind: 'pending_post', target_type: 'post', target_id: 81,
  target_username: 'writer', topic_id: 51, topic_title: '排队中的主题', post_number: 2,
  post_html: '<p>审核项目正文</p>', reports: [], payload: {}, created_at: '2026-11-28T10:00:00Z'
}

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18n.changeLanguage('zh-CN')
  const checks: string[] = []
  const check = (label: string, valid: boolean) => {
    if (!valid) throw Error(label)
    checks.push(label)
  }
  const host = document.createElement('main')
  host.style.cssText = 'display:flex; flex-direction:column; width:900px; height:650px'
  document.body.append(host)
  const calls: ApiRequest[] = []
  const opened: string[] = []
  const adminViews: AdminMountRequest[] = []
  const siteViews: SiteMountRequest[] = []
  let siteLoadSucceeds = false
  let siteLocation: ((viewId: string, path: string) => void) | undefined
  const unmounted: string[] = []
  const resolutions = () => calls.filter(c => c.path.endsWith('/resolve'))
  let auth: AuthState = { status: 'signedIn', username: 'site-mod' }
  let resolved = false
  let nodeAccess = true
  window.nodeloc = {
    auth: { getState: async () => auth },
    app: { getInfo: async () => ({ themeSource: 'system' }) },
    notifications: { getCounts: async () => ({ allUnread: 0, unreadHighPriority: 0 }) },
    browser: {
      open: async (url: string) => { opened.push(url) },
      mountSiteView: async (request: SiteMountRequest) => { siteViews.push(request); return siteLoadSucceeds },
      mountAdmin: async (request: AdminMountRequest) => { adminViews.push(request); return true }
    },
    apps: { update: async () => true, unmount: async (viewId: string) => { unmounted.push(viewId) } },
    events: {
      onAdminLocation: () => () => {}, onNotificationCounts: () => () => {},
      onSiteLocation: (listener: typeof siteLocation) => { siteLocation = listener; return () => { siteLocation = undefined } }
    },
    shell: { openExternal: async (url: string) => { opened.push(url) } },
    api: { request: async (request: ApiRequest) => {
      calls.push(request)
      let data: unknown
      if (request.path === '/api/v1/notifications') data = { notifications: [
        makeNotice(1, siteNotice, '/review?item=22'), makeNotice(2, nodeNotice, '/n/science/manage?item=23#review')
      ] }
      else if (request.path === '/api/v1/me') data = { user: { id: 1, username: auth.username, role: 'user', trust_level: 1 } }
      else if (request.path === '/api/v1/points') data = { balance: 0 }
      else if (request.path === '/api/v1/chat') data = { channels: [], directs: [], groups: [], unread_count: 0 }
      else if (request.path === '/api/v1/custom-feeds') data = { feeds: [] }
      else if (request.path === '/api/v1/checkin') data = { checked_in_today: true }
      else if (request.path === '/api/v1/me/status') data = { status: null }
      else if (request.path === '/api/v1/me/settings') data = { settings: { show_online: true } }
      else if (request.path === '/api/v1/me/permissions') data = {
        permissions: auth.username === 'site-mod' ? ['admin.review'] : [], limits: {}
      }
      else if (request.path === siteQueue) data = {
        items: resolved ? (request.query?.item ? [{ ...siteItem, status: 'approved' }] : []) : [siteItem],
        counts: { pending: resolved ? 0 : 1, approved: resolved ? 1 : 0 }, kind_counts: { pending_post: 1 },
        risk_failed: 0, reputation_penalty_max: 20, next_before: null
      }
      else if (request.path === siteQueue + '/22/resolve') {
        resolved = true
        data = { ok: true }
      }
      else if (request.path === '/api/v1/nodes/science/manage' || request.path === nodeQueue) {
        if (!nodeAccess) return { ok: false, error: { kind: 'forbidden', status: 403 } }
        if (request.path === nodeQueue) {
          const focus = Number(request.query?.item) === 23
          data = { items: [{ ...siteItem, id: focus ? 23 : 80, topic_title: focus ? 'Science 指定审核项' : 'Science 待审首项' }],
            counts: { pending: 1 }, next_before: null }
        } else data = { can_edit: false, node: { name: 'Science' }, rules: [], moderators: [] }
      }
      else throw Error('Unmocked API request ' + request.path)
      return { ok: true, status: 200, data }
    } }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  const setAccount = (next: AuthState) => {
    auth = next
    client.setQueryData(AUTH_STATE_KEY, auth)
  }
  setAccount(auth)
  let renderError: unknown
  const root = createRoot(host, { onUncaughtError: error => { renderError = error } })
  let go: NavigateFunction
  function Screens() {
    go = useNavigate()
    const location = useLocation()
    return <><output>{location.pathname + location.search}</output><Routes>
      <Route path="/" element={<><HomeSidebar /><UserBar /></>} />
      <Route path="/inbox" element={<InboxPage />} />
      <Route path="/review" element={<SiteReviewPage />} />
      <Route path="/admin/*" element={<AdminPage />} />
      <Route element={<><TitleBar /><Outlet /></>}>
        <Route path="/t/51/3" element={<PostContent size="reply" html='<a href="https://www.nodeloc.com/permissions">用户组与权限</a>' />} />
        <Route path="/site" element={<SitePage />} />
      </Route>
      <Route path="/n/:slug/mod/:section" element={<NodeModPage />} />
    </Routes></>
  }
  const until = async (label: string, valid: () => boolean) => {
    for (let i = 0; i < 150; i++) {
      if (renderError) throw renderError
      if (valid()) { checks.push(label); return }
      await new Promise(resolve => setTimeout(resolve, 20))
    }
    throw Error(label + '\n' + host.innerText.slice(0, 1200) + '\nOpened: ' + opened.join(', '))
  }
  const button = (name: RegExp) => Array.from(host.querySelectorAll('button')).find(b => name.test(b.textContent?.trim() ?? ''))
  const approve = () => button(/^(通过|批准发布|批准|通过并发布)$/)
  const route = () => host.querySelector('output')?.textContent
  try {
    check('Admin review links retain the selected item in the desktop route',
      siteUrlToRoute(new URL('/admin/review?item=22', SITE_ORIGIN)) === '/review?item=22')
    check('Both node review URL formats retain the requested item',
      ['/n/science/manage?item=23#review', '/n/science/mod/review?item=23'].every(url =>
        siteUrlToRoute(new URL(url, SITE_ORIGIN)) === '/n/science/mod/review?item=23'))
    root.render(<QueryClientProvider client={client}><MemoryRouter><Screens /></MemoryRouter></QueryClientProvider>)
    const menuLink = () => host.querySelector<HTMLAnchorElement>('a[href="/review"]')
    await until('The home menu shows the review queue for a user granted admin.review', () => menuLink()?.textContent === '审核队列')
    go!('/t/51/3')
    const replyLink = () => host.querySelector<HTMLAnchorElement>('a[href$="/permissions"]')
    await until('The reply contains a permissions link', () => route() === '/t/51/3' && !!replyLink())
    replyLink()!.click()
    const retry = () => button(new RegExp('^' + i18n.t('common.retry') + '$'))
    await until('A failed permissions page opens a retry action at the same in-app address', () =>
      route() === paths.sitePage('/permissions') && siteViews[0]?.expectedUsername === 'site-mod' &&
      host.textContent!.includes(i18n.t('errors.sitePageLoad')) && !!retry())
    siteLoadSucceeds = true
    retry()!.click()
    await until('Retry mounts the permissions page for the current account and dismisses the error', () =>
      siteViews.length === 2 && siteViews[1].url === SITE_ORIGIN + '/permissions' && !retry() && unmounted.includes(siteViews[0].viewId))
    siteLocation!(siteViews[1].viewId, '/faq?lang=zh#group')
    await until('Following a link inside the web page updates desktop history without remounting it', () =>
      route() === paths.sitePage('/faq?lang=zh#group') && siteViews.length === 2)
    const back = () => host.querySelector<HTMLButtonElement>('header button[aria-label="' + i18n.t('nav.back') + '"]')!
    back().click()
    await until('The desktop Back button restores the previous permissions URL', () =>
      route() === paths.sitePage('/permissions') && siteViews.length === 3 && siteViews[2].url === SITE_ORIGIN + '/permissions')
    back().click()
    await until('Back returns to the original reply and releases its embedded page', () =>
      route() === '/t/51/3' && !!replyLink() && unmounted.includes(siteViews[2].viewId) && !opened.length)
    go!('/')
    await until('The home menu is available after leaving the reader', () => !!menuLink())
    menuLink()!.click()
    await until('The home menu opens the pending site queue in place', () =>
      route() === '/review' && calls.some(c => c.path === siteQueue && c.query?.status === 'pending' && c.expectedUsername === 'site-mod') && !!approve())
    go!('/')
    const accountMenu = () => host.querySelector<HTMLButtonElement>('button[aria-label="' + i18n.t('account.menu') + '"]')
    await until('The account menu is available', () => !!accountMenu())
    accountMenu()!.click()
    const adminEntry = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(el => el.textContent === i18n.t('settings.menu.admin'))
    await until('The authorized account menu includes Administration', () => !!adminEntry())
    adminEntry()!.click()
    await until('Administration mounts the staff website inside the current desktop window', () =>
      route() === '/admin' && adminViews.some(v => v.expectedUsername === 'site-mod' && new URL(v.url).pathname === '/admin'))
    go!('/inbox')
    await until('Leaving administration releases its embedded view', () => unmounted.includes(adminViews[0].viewId))
    await until('The inbox displays the server’s moderation notification', () => !!button(new RegExp(siteNotice)))
    button(new RegExp(siteNotice))!.click()
    await until('Opening a staff notice reads the selected review item in the current window', () =>
      route() === '/review?item=22' && calls.some(c => c.path === siteQueue && Number(c.query?.item) === 22) && !!approve())
    check('The selected item displays its evidence', host.innerText.includes('审核项目正文'))
    approve()!.click()
    await until('A review decision offers an in-app cancellation', () => !!button(/^取消$/))
    button(/^取消$/)!.click()
    await until('Cancelling leaves the item pending and submits no decision', () => !button(/^取消$/) && !!approve() && !resolutions().length)
    approve()!.click()
    await until('The confirmation is shown before approval', () => !!button(/^取消$/))
    const confirm = button(/^(确认|确定|确认通过|确认处理|确认提交|确认批准)$/)
    check('The moderator can confirm the pending decision', !!confirm)
    confirm!.click()
    await until('Confirming sends one approve decision to the selected site item and refreshes the queue', () => {
      const mutations = resolutions()
      return mutations.length === 1 && mutations[0].path === siteQueue + '/22/resolve' &&
        mutations[0].method === 'POST' && mutations[0].expectedUsername === 'site-mod' &&
        (mutations[0].json as { action?: string })?.action === 'approve' &&
        calls.filter(c => c.path === siteQueue && Number(c.query?.item) === 22).length >= 2 && !approve()
    })
    const siteCalls = calls.filter(c => c.path === siteQueue).length
    setAccount({ status: 'signedIn', username: 'node-mod' })
    await until('A node moderator cannot read cached site-review content', () =>
      host.innerText.includes(i18n.t('siteReview.denied')) && !host.innerText.includes('审核项目正文'))
    go!('/')
    await until('The home menu hides the site queue from accounts without admin.review', () =>
      !!accountMenu() && calls.some(c => c.path === '/api/v1/me/permissions' && c.expectedUsername === 'node-mod') && !menuLink())
    go!('/inbox')
    await until('The scoped moderator notification appears in the inbox', () => !!button(new RegExp(nodeNotice)))
    button(new RegExp(nodeNotice))!.click()
    await until('The node moderator sees the specific item from the notification', () =>
      route() === '/n/science/mod/review?item=23' && calls.some(c => c.path === nodeQueue && Number(c.query?.item) === 23 &&
        c.expectedUsername === 'node-mod') && host.innerText.includes('Science 指定审核项'))
    go!('/n/science/mod/review?item=99')
    await until('An item missing from the scoped response cannot select another case', () =>
      host.innerText.includes(i18n.t('siteReview.missing')) && !host.innerText.includes('Science 待审首项') && !approve())
    const nodeReads = () => calls.filter(c => c.path === nodeQueue).length
    const beforeInvalid = nodeReads()
    go!('/n/science/mod/review?item=invalid')
    await until('Malformed item numbers show an empty state without querying the queue', () =>
      route()?.endsWith('item=invalid') === true && host.innerText.includes(i18n.t('siteReview.missing')) && nodeReads() === beforeInvalid)
    button(/^返回队列$/)!.click()
    await until('Return to queue loads the normal scoped pending list', () =>
      route() === '/n/science/mod/review' && host.innerText.includes('Science 待审首项') && !!approve())
    nodeAccess = false
    await client.invalidateQueries({ queryKey: ['node-review', 'science'] })
    await until('Revoked node access hides cached evidence and decisions', () =>
      host.innerText.includes(i18n.t('errors.forbidden')) && !host.innerText.includes('Science 待审首项') && !approve())
    const beforeDenied = nodeReads()
    setAccount({ status: 'signedIn', username: 'reader' })
    go!('/n/science/mod/review?item=23')
    await until('An ordinary account is denied by the node and sends no review request', () =>
      calls.some(c => c.path === '/api/v1/nodes/science/manage' && c.expectedUsername === 'reader') &&
      host.innerText.includes(i18n.t('errors.forbidden')) && nodeReads() === beforeDenied && !approve())
    setAccount({ status: 'signedOut' })
    go!('/review')
    await until('A signed-out deep link offers sign-in in the app', () => route() === '/review' && !!button(/登录/))
    check('Only the authorized account queried the site queue', calls.filter(c => c.path === siteQueue).length === siteCalls)
    check('Neither an app browser nor an external browser was opened', opened.length === 0)
    checks.push(...await verifyDecisions())
    return checks
  } finally {
    root.unmount()
    client.clear()
    host.remove()
  }
}
