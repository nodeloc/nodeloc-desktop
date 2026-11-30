import { TagsPage } from '../src/renderer/src/features/discover/TagsPage'
import { trapsTab } from './modal-focus'
import { TagFeedPage } from '../src/renderer/src/features/feed/TagFeedPage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from 'react-router'
import i18n, { i18nReady } from '../src/renderer/src/i18n'
import type { ApiRequest } from '../src/shared/api'
import { AUTH_STATE_KEY } from '../src/renderer/src/features/account/use-session'
import { MyNodesPage } from '../src/renderer/src/features/account/MyNodesPage'
import { siteUrlToRoute } from '../src/renderer/src/lib/routes'
import { SettingsPage } from '../src/renderer/src/features/settings/SettingsPage'
import { InboxPage } from '../src/renderer/src/features/inbox/InboxPage'
import { InboxPopover, useInboxPopover } from '../src/renderer/src/features/inbox/InboxPopover'
import { ChatDetailPanel } from '../src/renderer/src/features/chat/ChatDetailPanel'
import { TagResults } from '../src/renderer/src/features/search/SearchResults'
import { CreateNodeDialog } from '../src/renderer/src/features/nodes/CreateNodeDialog'
import { QuickSwitcher } from '../src/renderer/src/features/shortcuts/QuickSwitcher'
import { useShortcutsUi } from '../src/renderer/src/features/shortcuts/shortcuts-store'
import { SignInDialog } from '../src/renderer/src/features/account/SignInDialog'
import { useSignInDialog } from '../src/renderer/src/features/account/sign-in-store'
import { ConversationMenu } from '../src/renderer/src/features/chat/ChatManagement'
import type { ChatChannel } from '../src/renderer/src/features/chat/types'
import { CHANNELS_KEY } from '../src/renderer/src/features/chat/chat-api'
import { SITE_QUERY_KEY } from '../src/renderer/src/api/site'

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18n.changeLanguage('en')
  const reports: string[] = []
  const wait = async (label: string, test: () => boolean) => {
    for (let i = 0; i < 100 && !test(); i++) await new Promise((resolve) => setTimeout(resolve, 20))
    if (!test()) throw Error(label)
    reports.push(label)
  }
  const user = {
    id: 4,
    username: 'alice',
    name: 'Alice',
    bio_raw: 'Intro',
    location: 'Paris',
    website: 'https://example.com',
    created_at: '2024-01-01',
    avatar_url: null
  }
  const account = {
    settings: { notify: {}, show_online: true, show_joined_nodes: false },
    notify_defaults: { safe: { site: true, mail: true, tg: true } },
    delivery: { quiet: false, quiet_from: '22:00', quiet_to: '08:00', tz: 'UTC' }
  }
  const device={enabled:true,unreadBadge:true,sound:true,categories:{replies:true,likes:true,messages:true,chat:true,nodes:true,rewards:true,system:true}}
  const preferences={closeToTray:true,launchAtLogin:false,language:'system'}
  const requests: ApiRequest[] = []
  let failProfileWrite = false
  let owner = 'alice'
  const members = ['alice','bob']
  let groupName = 'Our group'
  window.confirm = () => true
  let tagFollowed = true
  const tagCalls: unknown[][] = []
  const request = async (req: ApiRequest) => {
    requests.push(req)
    let data: unknown
    if (req.path === '/api/v1/auth/providers')
      data = {
        providers: [
          { name: 'telegram', label: 'Telegram' },
          { name: 'apple', label: 'Apple' },
          { name: 'github', label: 'GitHub' }
        ]
      }
    else if (req.path === '/api/v1/auth/password-reset') data = null
    else if (req.path === '/api/v1/me') {
      if (req.method === 'PUT') {
        if (failProfileWrite) {
          failProfileWrite = false
          return { ok: false, error: { kind: 'offline' } }
        }
        const patch = req.json as { name: string; bio: string; location: string; website: string }
        Object.assign(user, { name: patch.name, bio_raw: patch.bio, location: patch.location, website: patch.website })
      }
      data = { user }
    }
    else if (req.path === '/api/v1/tags')
      data = {
        tags: [
          { id: 1, name: 'tech', topic_count: 2 },
          { id: 2, name: 'open', topic_count: 5 }
        ]
      }
    else if (req.path === '/api/v1/tags/tech/follow') {
      tagFollowed = req.method === 'PUT'
      data = { name: 'tech', following: tagFollowed }
    } else if (req.path === '/api/v1/me/settings') data = account
    else if (req.path === '/api/v1/me/account') data = { account: { phone: '5551234', has_password: true } }
    else if (req.path === '/api/v1/me/identities')
      data = { identities: [{ provider: 'github', label: 'GitHub', linked: true, name: 'Alice' }], has_password: true }
    else if (req.path === '/api/v1/me/restrictions') data = { restrictions: [] }
    else if (req.path === '/api/v1/me/blocks') data = { users: [{ username: 'blocked-user', name: 'Blocked user' }] }
    else if (req.path === '/api/v1/me/node-blocks') data = { nodes: [{ slug: 'news', name: 'News' }] }
    else if (req.path === '/api/v1/me/groups') data = { groups: [], primary_group_id: 0 }
    else if (req.path === '/api/v1/me/permissions') data = { permissions: [], limits: {} }
    else if (req.path === '/api/v1/nodes/recommended') data = { nodes: [] }
    else if (req.path === '/api/v1/me/nodes')
      data = {
        joined: [
          {
            slug: 'owner',
            name: 'Owned Node',
            owner: true,
            role: 'moderator',
            pinned: false,
            member_count: 8,
            pending: { reports: 1, queued: 2, join_requests: 0 }
          },
          {
            slug: 'member',
            name: 'Member Node',
            owner: false,
            role: 'member',
            notification_level: 'normal',
            member_count: 7
          }
        ],
        frequent: []
      }
    else if (req.path === '/api/v1/notifications')
      data = {
        notifications: [
          {
            id: 9,
            kind: 'mention',
            actor: 'bob',
            created_at: new Date().toISOString(),
            read: false,
            data: { title: 'New mention', body: 'Hello Alice' }
          }
        ],
        unread: 1
      }
    else if (req.path === '/api/v1/chat') data = { directs: [], channels: [], groups: [{ id:45, name:groupName, members, owner_me:owner==='alice', member_count:members.length }], unread_count:0 }
    else if (req.path === '/api/v1/mention-candidates') data = { users: [{username:'sandy'}] }
    else if (req.path === '/api/v1/chat/groups/45/members') {
      if (req.method === 'POST') members.push(...(req.json as {usernames:string[]}).usernames)
      data = { members: members.map(username => ({ username, owner: username===owner, me:username==='alice'})), max_members:20, owner_me:owner==='alice' }
    }
    else if (req.path === '/api/v1/chat/groups/45' && req.method === 'PUT') { const body = req.json as {name?:string;owner?:string}; groupName = body.name ?? groupName; owner = body.owner ?? owner; data = {} }
    else if (req.path === '/api/v1/chat/channels/50/messages') data = {messages:[{ id:123, from_me:false, sender:'bob',html:'hi',created_at:new Date().toISOString() }], conversation_id:50}
    else if (req.path === '/api/v1/chat/conversations/50/read' || req.path === '/api/v1/chat/channels/50') data = {}
    else if (req.path === '/api/v1/search')
      data = { tags: [{ name: 'tech', label: 'Technology', topic_count: 2 }], has_more: false }
    else if (req.path === '/api/v1/nodes/slug-available') data = { slug: 'ok', available: true }
    else if (req.path === '/api/v1/nodes' && req.method === 'POST') data = { node: { slug: 'leather' } }
    else data = {}
    return { ok: true, status: 200, data }
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'alice' })
  client.setQueryData(CHANNELS_KEY, {
    publicChannels: [],
    directChannels: [{ id: 45, chatable_type: 'Group', title: 'Our group' }]
  })
  client.setQueryData(SITE_QUERY_KEY, {
    categories: [{ id: 1, slug: 'crafts', name: 'Crafts' }],
    post_action_types: [],
    notification_types: {},
    trust_levels: {}
  })
  let shortcut: string | undefined
  let refocused = 0
  window.nodeloc = {
    api: { request },
    siteViews: {
      tags: async (actor: string) => {
        tagCalls.push(['index', actor])
        return [
          { name: 'tech', label: 'Tech', today: 12, topicCount: 2, following: tagFollowed },
          { name: 'open', label: 'Open', today: 1, topicCount: 5, following: false }
        ]
      },
      tag: async (name: string, actor: string, filter: string, page: number) => {
        tagCalls.push([name, actor, filter, page])
        return {
          label: 'Tech',
          description: 'All about tech',
          following: tagFollowed,
          followers: 2,
          rules: ['Use this tag for tech'],
          leaders: [{ username: 'bob', detail: '3 posts' }],
          related: [{ name: 'open', label: 'Open' }],
          filters: [
            { href: '/tag/tech', label: 'Latest' },
            { href: '/tag/tech?filter=replies', label: 'Most replies' }
          ],
          topics: [
            { id: 712, title: 'Tech topic', node: 'news', author: 'bob', tags: [], replies: 6, time: 'now', solved: '' }
          ],
          next: '/tag/tech?filter=replies&page=2'
        }
      }
    },
    notifications: {getSettings:async()=>({...device}),updateSettings:async(patch:Partial<typeof device>)=>Object.assign(device,patch)},
    auth: {
      getState: async () => ({ status: 'signedIn', username: 'alice' }),
      start: async (provider?: string) => {
        shortcut = provider
        return { status: 'pending' }
      },
      reopenBrowser: async () => { refocused++ },
      cancel: async () => ({ status: 'signedOut' })
    },
    app: { getInfo: async () => ({ themeSource: 'system', isPackaged: true }), getPreferences: async () => ({...preferences}),updatePreferences:async(patch:Partial<typeof preferences>)=>Object.assign(preferences,patch) },
    events: { onAuthError: () => () => {}, onUpdateState: () => () => {} }
  } as unknown as typeof window.nodeloc
  const mount = document.createElement('div')
  document.body.append(mount)
  const root = createRoot(mount)
  let nav: NavigateFunction
  function App() {
    nav = useNavigate()
    return (
      <>
        <Routes>
          <Route path="/tag-directory" element={<TagsPage />} />
          <Route path="/tag/:slug" element={<TagFeedPage />} />
          <Route path="/my/nodes" element={<MyNodesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/channel-menu" element={<ConversationMenu channel={{id:50, chatable_type:'Category', title:'Translated', sourceName:'Original name', sourceDescription:'Source', slug:'sample', current_user_membership:{following:true}} as ChatChannel}/>}/>
          <Route path="/group" element={<ChatDetailPanel channelId="45" />} />
          <Route path="/tags" element={<TagResults text="tech" terms={[]} />} />
          <Route path="/new-node" element={<CreateNodeDialog onClose={() => {}} />} />
          <Route path="/n/leather" element={<div>Created node</div>} />
          <Route path="/" element={<button onClick={() => useInboxPopover.getState().toggle()}>Inbox</button>} />
        </Routes>
        <InboxPopover />
        <QuickSwitcher />
        <SignInDialog />
      </>
    )
  }
  try {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/settings?tab=profile']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    )
    await wait(
      'Profile editor displays native profile and privacy fields',
      () => !!mount.querySelector('input[value="Alice"]') && !!mount.textContent?.includes('Show online status')
    )
    const bio = mount.querySelector('textarea')!
    bio.focus()
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(bio, 'Updated biography')
    bio.dispatchEvent(new Event('input', { bubbles: true }))
    bio.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    await wait('Leaving the biography saves it with the other public fields and the correct account', () =>
      requests.filter(r => r.path === '/api/v1/me' && r.method === 'PUT' && r.expectedUsername === 'alice').length === 1 &&
      user.bio_raw === 'Updated biography' && user.location === 'Paris'
    )
    failProfileWrite = true
    const pendingBio = mount.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(pendingBio, 'Keep this edit')
    pendingBio.dispatchEvent(new Event('input', { bubbles: true }))
    nav!('/settings?tab=account')
    await wait('A section change flushes the unsaved biography', () =>
      requests.filter(r => r.path === '/api/v1/me' && r.method === 'PUT').length === 2)
    nav!('/settings?tab=profile')
    await wait('An unsuccessful save retains the biography when reopening Profile', () =>
      mount.querySelector('textarea')?.value === 'Keep this edit' && !!mount.querySelector('form [role=alert] button'))
    mount.querySelector<HTMLButtonElement>('form [role=alert] button')!.click()
    await wait('Retrying saves the retained text and clears the error', () =>
      user.bio_raw === 'Keep this edit' && !mount.querySelector('form [role=alert]'))
    const menuButtons = Array.from(mount.querySelectorAll('aside nav button'))
      .slice(0, 13)
      .map((node) => node.textContent)
    await wait(
      'Desktop settings exposes all thirteen design sections in order',
      () =>
        menuButtons.join('|') ===
        'My account|Profile|Linked accounts|Privacy and security|Account status|Appearance|Notifications|Keyboard shortcuts|Language and time|Startup and tray|Feed preferences|Block list|Drafts and cache'
    )
    nav!('/settings?tab=account')
    await wait(
      'Account details use the authenticated v1 response',
      () => mount.textContent?.includes('5551234') === true
    )
    nav!('/settings?tab=identities')
    await wait(
      'Linked account providers reflect backend configuration',
      () => mount.textContent?.includes('GitHub') === true
    )
    nav!('/settings?tab=status')
    await wait(
      'Account status reflects an empty restriction list',
      () => mount.textContent?.includes('good standing') === true
    )
    nav!('/settings?tab=blocks')
    await wait(
      'Block list uses the authenticated user collection',
      () => mount.textContent?.includes('blocked-user') === true
    )
    Array.from(mount.querySelectorAll('button'))
      .find((b) => b.textContent === 'Unblock')
      ?.click()
    await wait('Unblock targets the selected user with an account-bound DELETE', () =>
      requests.some(
        (r) => r.method === 'DELETE' && r.path === '/api/v1/users/blocked-user/block' && r.expectedUsername === 'alice'
      )
    )
    mount.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click()
    await wait('Closing settings opened by a direct link returns home', () => mount.textContent === 'Inbox')
    nav!('/my/nodes?tab=own')
    await wait(
      'Owned nodes filter honors owner flag and displays pending work',
      () =>
        !!mount.querySelector('a[href="/n/owner/mod/review"]') &&
        !!mount.querySelector('a[href="/n/owner"]') &&
        !mount.querySelector('a[href="/n/member"]')
    )
    nav!('/my/nodes?tab=mem')
    await wait(
      'Member nodes show notifications and pin controls',
      () => !!mount.querySelector('button[aria-label="Notification level"]')
    )
    await wait(
      'Website links retain settings fragments and authenticated node filters',
      () =>
        siteUrlToRoute(new URL('https://www.nodeloc.com/settings#notify')) === '/settings?tab=notifications' &&
        siteUrlToRoute(new URL('https://www.nodeloc.com/settings#groups')) === null &&
        siteUrlToRoute(new URL('https://www.nodeloc.com/my/nodes?tab=mod&q=test')) === '/my/nodes?tab=mod&q=test'
    )
    nav!('/settings?tab=notifications')
    await wait(
      'Notification matrix preserves mandatory in-app security alerts',
      () => !!mount.querySelector<HTMLInputElement>('input[aria-label="Account security · In app"]')?.disabled
    )
    await wait('Delivery matrix matches in-app, desktop and email and locks security on each channel',()=>Array.from(mount.querySelectorAll('thead th')).slice(1).map(e=>e.textContent).join('|')==='In app|System notifications|Email' && Array.from(mount.querySelectorAll<HTMLInputElement>('input[aria-label^="Account security ·"]')).every(e=>e.disabled))
    mount.querySelector<HTMLInputElement>('input[aria-label="Mentions and replies · System notifications"]')?.click()
    await wait('System notification choice persists to device settings',()=>!device.categories.replies)
    const badge=Array.from(mount.querySelectorAll<HTMLElement>('[role=switch]')).find(el=>el.parentElement?.textContent?.includes('Unread badge'))
    badge?.click()
    await wait('Unread badge preference persists independently of received counts',()=>!device.unreadBadge)
    nav!('/settings?tab=window')
    await wait('Startup and tray read native preferences',()=>!!mount.textContent?.includes('Minimize to tray'))
    nav!('/settings?tab=language')
    await wait('Language and time lists the backend quiet-hour zone',()=>mount.querySelector<HTMLSelectElement>('select')?.value==='UTC')
    Array.from(mount.querySelectorAll<HTMLButtonElement>('button[role=radio]')).find(el=>el.textContent==='English')?.click()
    await wait('Explicit language selection saves to v1 for the current user and the desktop',()=>preferences.language==='en' && requests.some(req=>req.path==='/api/v1/locale' && req.method==='POST' && req.expectedUsername==='alice'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await wait('Escape skips other settings links and returns to the original My nodes screen', () =>
      !!mount.querySelector('a[href^="/n/"]') && !mount.querySelector('button[aria-label="Close"]'))
    nav!('/')
    await wait('Notification trigger rendered', () => mount.textContent === 'Inbox')
    mount.querySelector('button')!.click()
    await wait(
      'Inbox popover shows real notification and body',
      () => document.querySelector('[role=dialog]')?.textContent?.includes('Hello Alice') === true
    )
    Array.from(document.querySelectorAll('button'))
      .find((el) => el.textContent?.includes('Open notification center'))
      ?.click()
    await wait(
      'Popover footer navigates to the full notification center',
      () => !document.querySelector('[role=dialog]') && !!mount.querySelector('[role=radio]')
    )
    Array.from(mount.querySelectorAll('button'))
      .find((el) => el.textContent === 'Mentions')
      ?.click()
    await wait('Mentions tab requests filtered server page', () =>
      requests.some((r) => r.path === '/api/v1/notifications' && r.query?.filter === 'mention')
    )
    nav!('/group')
    await wait('Group sidebar renders members from the v1 roster', () => !!mount.textContent?.includes('alice'))
    const chatButton = (text:string) => Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text)
    const chatInput = (input:HTMLInputElement, value:string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    chatButton('Add members')!.click()
    await wait('Group owners can search for invitees',()=>!!mount.querySelector('input[type=search]'))
    chatInput(mount.querySelector('input[type=search]')!, 'sandy')
    await wait('Invite candidates use real usernames',()=>!!chatButton('Invite @sandy'))
    chatButton('Invite @sandy')!.click()
    await wait('Inviting adds a group member through the account-bound API',()=>!!mount.querySelector('a[href="/u/sandy"]') && requests.some(r=>r.path.endsWith('/45/members')&&r.method==='POST'&&r.expectedUsername==='alice'))
    chatButton('Rename group')!.click()
    await wait('The owner can edit the current group name',()=>!!mount.querySelector('input[value="Our group"]'))
    chatInput(mount.querySelector('input[value="Our group"]')!, 'Study group')
    chatButton('Save')!.click()
    await wait('Renaming uses the group endpoint',()=>groupName==='Study group' && !!chatButton('Transfer ownership'))
    chatButton('Transfer ownership')!.click()
    await wait('Transfer lists real group members',()=>!!mount.querySelector('a[href="/u/bob"]')?.parentElement?.querySelector('button'))
    mount.querySelector('a[href="/u/bob"]')!.parentElement!.querySelector('button')!.click()
    await wait('Transferring ownership removes previous owner controls',()=>owner==='bob' && !!chatButton('Leave group') && !chatButton('Add members') && !chatButton('Rename group'))
    nav!('/channel-menu')
    await wait('Channel header has its official conversation menu',()=>!!mount.querySelector('button[aria-label=More]'))
    mount.querySelector<HTMLButtonElement>('button[aria-label=More]')!.click()
    await wait('Ordinary channel members have read and leave actions',()=>!!chatButton('Mark all as read') && !!chatButton('Leave channel') && !chatButton('Archive channel'))
    chatButton('Mark all as read')!.click()
    await wait('Mark all as read uses the latest message ID',()=>requests.some(r=>r.path.endsWith('/50/read')&&r.expectedUsername==='alice'&&(r.json as {message_id:number}).message_id===123))
    client.setQueryData(['account-permissions','alice'], { permissions:['chat.channels'],limits:{} })
    mount.querySelector<HTMLButtonElement>('button[aria-label=More]')!.click()
    await wait('Channel managers can edit or archive',()=>!!chatButton('Edit channel') && !!chatButton('Archive channel'))
    chatButton('Edit channel')!.click()
    await wait('Channel editing preserves original untranslated fields',()=>!!document.querySelector('input[value="Original name"]') && !!document.querySelector('input[value="sample"]:disabled'))
    document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
    chatButton('Save')!.click()
    await wait('Channel editing preserves source text on permission-only updates',()=>requests.some(r=>r.path==='/api/v1/chat/channels/50'&&r.method==='PUT'&&r.expectedUsername==='alice' && (r.json as {name:string}).name==='Original name'&&(r.json as {staff_only:boolean}).staff_only===true))
    nav!('/tags')
    await wait('Search tag results link to the real tag route', () => !!mount.querySelector('a[href="/tag/tech"]'))
    nav!('/tag-directory')
    await wait(
      'Tag directory merges v1 metadata with viewer-specific follows',
      () => mount.querySelectorAll('article').length === 2 && tagCalls.some((c) => c[0] === 'index' && c[1] === 'alice')
    )
    Array.from(mount.querySelectorAll('button'))
      .find((b) => b.textContent === 'Following 1')
      ?.click()
    await wait(
      'Following filter shows only followed tags',
      () => mount.querySelectorAll('article').length === 1 && !!mount.querySelector('a[href="/tag/tech"]')
    )
    mount.querySelector<HTMLButtonElement>('article button')?.click()
    await wait(
      'Unfollowing is an account-bound v1 DELETE and removes the row',
      () =>
        requests.some(
          (r) => r.method === 'DELETE' && r.path === '/api/v1/tags/tech/follow' && r.expectedUsername === 'alice'
        ) && !mount.querySelector('article')
    )
    nav!('/tag/tech?filter=replies&page=2')
    await wait(
      'Tag filters and page are preserved with related links, participants and topic rows',
      () =>
        tagCalls.some((c) => c.join('|') === 'tech|alice|replies|2') &&
        !!mount.querySelector('a[href="/tag/open"]') &&
        !!mount.querySelector('a[href="/t/712"]') &&
        !!mount.querySelector('a[href="/u/bob"]')
    )
    await wait(
      'Website tag URLs retain supported filters and paging',
      () =>
        siteUrlToRoute(new URL('https://www.nodeloc.com/tag/tech?filter=replies&page=2')) ===
        '/tag/tech?filter=replies&page=2'
    )
    nav!('/new-node')
    await wait(
      'Create-node dialog opens with native sections',
      () => !!document.querySelector('#create-node option[value=crafts]')
    )
    const form = document.querySelector<HTMLFormElement>('#create-node')!
    form.requestSubmit()
    await wait(
      'Missing values keep node form open and never create a node',
      () =>
        !!form.querySelector('[role=alert]') && !requests.some((r) => r.path === '/api/v1/nodes' && r.method === 'POST')
    )
    const change = (input: HTMLInputElement, value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const fields = form.querySelectorAll<HTMLInputElement>('input:not([type])')
    change(fields[0], 'Leather')
    change(fields[1], 'leather')
    const select = form.querySelector('select')!
    select.value = 'crafts'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await wait('Node slug availability is checked using v1', () =>
      requests.some((r) => r.path.endsWith('/slug-available') && r.query?.slug === 'leather')
    )
    form.requestSubmit()
    await wait(
      'Verified node is created with native visibility and navigates to its returned slug',
      () =>
        mount.textContent === 'Created node' &&
        requests.some(
          (r) =>
            r.path === '/api/v1/nodes' &&
            r.method === 'POST' &&
            r.json?.parent === 'crafts' &&
            r.json?.topic_policy === 'members' &&
            r.json?.visibility === 'public'
        )
    )
    useShortcutsUi.getState().setSwitcherOpen(true)
    const pickerField = () => document.querySelector<HTMLInputElement>('[data-quick-switcher] input[role=combobox]')
    await wait('Signed-in menu destinations are searchable by their displayed names', () => !!pickerField() &&
      !!document.querySelector('[data-quick-switcher] [id$="menu:/my/nodes"]'))
    for (const [query, route] of [['Drafts','/drafts'], ['Leaderboard','/rank'], ['My nodes','/my/nodes']]) {
      change(pickerField()!, query)
      await wait('Ctrl K finds ' + route, () => !!document.querySelector('[data-quick-switcher] [id$="menu:' + route + '"]'))
    }
    change(pickerField()!, '')
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
    useShortcutsUi.getState().setSwitcherOpen(true)
    await wait(
      'Quick switcher opens an accessible keyboard picker',
      () => !!document.querySelector('[data-quick-switcher] input[role=combobox]')
    )
    await wait('Signed-out switcher hides cached conversations', () => {
      const picker = document.querySelector('[data-quick-switcher]')
      return !!picker && !picker.textContent?.includes('Our group')
    })
    document
      .querySelector('[data-quick-switcher] input')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await wait('Escape returns from quick switcher', () => !document.querySelector('[data-quick-switcher]'))
    const loginTrigger = document.createElement('button')
    document.body.append(loginTrigger)
    loginTrigger.onclick = () => useSignInDialog.getState().show()
    loginTrigger.focus()
    loginTrigger.click()
    const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')!
    const button = (label: string) =>
      Array.from(dialog()?.querySelectorAll('button') ?? []).find((b) => b.textContent?.includes(label))
    await wait('Sign-in shortcuts follow desktop order and reflect enabled v1 providers', () => {
      const names = Array.from(dialog()?.querySelectorAll('button') ?? []).filter((b) =>
        /Telegram|GitHub|Google|Apple/.test(b.textContent ?? '')
      )
      return (
        names.length === 2 &&
        names[0].textContent?.includes('GitHub') === true &&
        names[1].textContent?.includes('Telegram') === true
      )
    })
    const providers = ['GitHub', 'Google', 'Telegram']
    client.setQueryData(['auth-providers'], { providers: providers.map(label => ({ name: label.toLowerCase(), label })) })
    await wait('All enabled sign-in providers have distinct decorative SVG marks and one text label', () => {
      const marks = providers.map(label => {
        const control = button(label)
        if (!control || control.textContent?.trim() !== label) return undefined
        const svg = control.querySelector('svg')
        if (svg?.closest('[aria-hidden="true"]')) {
          return [...svg.querySelectorAll('path[d]')].map(path => path.getAttribute('d')).join(' ')
        }
        const image = control.querySelector<HTMLImageElement>('img[alt=""]')
        if (image && (image.src.startsWith('data:image/svg+xml') || image.src.endsWith('.svg'))) return image.src
      })
      return marks.every(Boolean) && new Set(marks).size === providers.length
    })
    for (const label of providers) {
      const control = button(label)!
      control.focus()
      await wait(label + ' is reachable by keyboard', () => control.tabIndex === 0 && document.activeElement === control)
      control.click()
      await wait(label + ' starts its own sign-in flow', () => shortcut === label.toLowerCase() && !!button('Cancel sign-in'))
      button('Cancel sign-in')!.click()
      await wait('Cancelling ' + label + ' restores sign-in choices', () => !!button(label))
    }
    await wait('Sign-in traps both forward and backward Tab', () => trapsTab(dialog()))
    dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await wait('Closing sign-in restores the opener', () => !dialog() && document.activeElement === loginTrigger)
    loginTrigger.click()
    await wait('The sign-in form reopens', () => !!button('Forgot password'))
    button('Forgot password')!.click()
    await wait('Forgot password opens the email recovery form', () =>
      Boolean(dialog().querySelector('input[type=email]'))
    )
    const email = dialog().querySelector<HTMLInputElement>('input[type=email]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(email, 'reader@example.com')
    email.dispatchEvent(new Event('input', { bubbles: true }))
    await wait('A valid email enables recovery', () => button('Send reset email')?.disabled === false)
    button('Send reset email')!.click()
    await wait(
      'Reset is sent to the v1 request endpoint',
      () =>
        requests.some(
          (req) =>
            req.path === '/api/v1/auth/password-reset' &&
            req.method === 'POST' &&
            (req.json as { email: string }).email === 'reader@example.com'
        ) && !!dialog().querySelector('[role=status]')
    )
    button('Back to sign in')!.click()
    await wait('Returning to sign-in shows the available shortcuts', () => !!button('GitHub'))
    button('GitHub')!.click()
    await wait(
      'Packaged sign-in can reopen the browser or accept a pasted callback',
      () => shortcut === 'github' && !!button('Open browser again') && !!document.getElementById('auth-callback')
    )
    button('Cancel sign-in')!.click()
    client.setQueryData(['app-info'], { isPackaged: false, themeSource: 'system' })
    await wait('Development offers its own sign-in window', () => !!button('Open sign-in window'))
    button('Open sign-in window')!.click()
    await wait('Development sign-in returns to the test window without a pasted callback', () =>
      shortcut === undefined && !!button('Return to sign-in window') && !document.getElementById('auth-callback'))
    button('Return to sign-in window')!.click()
    await wait('Returning to a pending sign-in reuses the existing authorization', () => refocused === 1)
    loginTrigger.remove()
    return reports
  } finally {
    root.unmount()
    client.clear()
    mount.remove()
  }
}
