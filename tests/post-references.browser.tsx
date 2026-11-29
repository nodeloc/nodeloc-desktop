import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router'
import type { ApiRequest } from '../src/shared/api'
import type { ReferenceKind } from '../src/shared/site-views'
import { PostContent } from '../src/renderer/src/features/content/PostContent'
import { useLightbox } from '../src/renderer/src/features/media/lightbox-store'
import { ReferenceCards } from '../src/renderer/src/features/content/ReferenceCards'
import { AUTH_STATE_KEY, useAuthState } from '../src/renderer/src/features/account/use-session'
import { i18nReady } from '../src/renderer/src/i18n'
import { DeepLinkHandler } from '../src/renderer/src/layout/DeepLinkHandler'
import { useTagFollow } from '../src/renderer/src/features/discover/tag-catalog'
import { useFollowUser } from '../src/renderer/src/features/profile/use-follow'
import { useJoinNode } from '../src/renderer/src/features/social/use-joined-nodes'
import { useToastStore } from '../src/renderer/src/components/toast-store'

const html = '<p>谢谢 <a class="mention" href="/u/Alice" data-hc="user:Alice">@Alice</a>，发在 ' +
  '<a class="mention mn-node" href="/n/indie" data-hc="node:indie" data-ref="$indie" title="独立开发">' +
  '<span class="mn-av" data-letter="独" style="background:#738142" aria-hidden="true"></span>n/indie</a> ' +
  '<a class="mention mn-tag" href="/tag/%E5%BC%80%E6%BA%90" data-hc="tag:开源">#开源</a>。</p>' +
  '<p>$missing <code>@Override #开源 $indie</code> <a href="/u/Alice">Alice’s website link</a> ' +
  '<a class="mention" href="https://example.test/u/Alice" data-hc="user:Alice">@elsewhere</a></p>'
const permissionsUrl = 'https://www.nodeloc.com/permissions'
const gifUrl = 'https://static.nodeloc.com/original/94/94009fcd4371c9b48a04114115ab8b6981b45476.gif'
const replyLinks = '<p><a href="' + gifUrl + '">image</a> <a href="http://localhost:5173/u/James"><strong>James</strong></a></p>' +
  '<p><a class="onebox" href="' + permissionsUrl + '">' + permissionsUrl + '</a></p>' +
  '<p><a href="//nodeloc.com/faq?lang=zh#access">FAQ</a> ' +
  '<a href="https://elsewhere.example/permissions">External</a></p>'
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const until = async (test: () => unknown) => {
  for (let i = 0; i < 100; i++) { if (test()) return; await wait(20) }
  throw Error('Preview did not reach ' + test.toString() + ': ' + document.body.innerText.slice(0, 400))
}

export async function runTests() {
  await i18nReady
  const checks: string[] = []
  const check = (label: string, ok: unknown) => { if (!ok) throw Error(label); checks.push(label) }
  const calls: Array<{ kind: ReferenceKind; viewer: string | null; node?: string }> = []
  const writes: ApiRequest[] = []
  const externalLinks: string[] = []
  const browserWindows: string[] = []
  let statusSave: ApiRequest | undefined
  let statusText = '专注'
  let followed = false
  let member = false
  let followingAlice = false
  let blocked = false
  let failTag = false
  let undoTag: () => void
  let joinFromDirectory: () => void
  let followFromProfile: () => void
  let privateTag = true
  window.nodeloc = {
    events: { onOpenSitePage: () => () => {}, onDeepLink: () => () => {} },
    shell: { openExternal: async (href: string) => { externalLinks.push(href); return true } },
    browser: { open: async (href: string) => { browserWindows.push(href); return true } },
    api: { request: async (req: ApiRequest) => {
      if (req.path === '/api/v1/link-previews') return { ok: true, data: { previews: [
        { url: permissionsUrl, status: 'ready', title: '用户组与权限 - NodeLoc' }
      ] } }
      if (req.path === '/api/v1/me/status') {
        if (req.method === 'PUT') {
          statusSave = req
          statusText = (req.json as { text: string }).text
        }
        return { ok: true, data: { status: { emoji: '💬', text: statusText, pause: false } } }
      }
      writes.push(req)
      const on = req.method === 'PUT'
      if (req.path.startsWith('/api/v1/tags/')) {
        followed = on
        return { ok: true, data: { name: '开源', following: on } }
      }
      if (req.path === '/api/v1/nodes/indie/membership') member = on
      else if (req.path === '/api/v1/users/Alice/follow') followingAlice = on
      else if (req.path === '/api/v1/users/Alice/block') { blocked = on; if (on) followingAlice = false }
      else throw Error('Unexpected write to ' + req.path)
      return { ok: true, data: null }
    } },
    auth: { getState: async () => ({ status: 'signedIn', username: 'alice' }) },
    siteViews: { referenceCard: async (kind: ReferenceKind, name: string, viewer: string | null, node?: string) => {
      calls.push({ kind, viewer, node })
      await wait(40)
      if (kind === 'tag' && failTag) throw Error('Card access revoked')
      if (kind === 'user') return '<div class="hc-user"><a class="hc-name" href="/u/Alice">Alice</a><div class="hc-stats four">能量</div>' +
        (viewer === 'bob' ? '<button data-action="follow-user" aria-pressed="' + followingAlice + '">关注</button>' +
          '<button data-action="hc-more" data-on="' + blocked + '">更多</button>' :
          '<div class="hc-status">' + statusText + '</div><button data-action="status-open">设置状态</button>') + '</div>'
      if (kind === 'node') return '<div class="hc-node"><div class="hc-cover"></div><div class="hc-stats boxed">今日新帖</div>' +
        '<button data-action="hc-join" aria-pressed="' + member + '">加入</button></div>'
      return '<div class="hc-tag">' + (viewer === 'alice' && privateTag ? '<span>Account-scoped data</span>' : '') +
        '<a class="hc-tag-name" href="/tag/%E5%BC%80%E6%BA%90">' + name + '</a>' +
        '<button data-action="hc-tag-follow" aria-pressed="' + followed + '">' + (followed ? '已关注' : '关注') + '</button>' +
        '<div class="hc-bars"><span style="height:44%;position:fixed"></span></div><a href="javascript:alert(1)">invalid</a></div>'
    } }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'alice' })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  function Screen() {
    const location = useLocation()
    const auth = useAuthState()
    const toggle = useTagFollow()
    const membership = useJoinNode()
    const follow = useFollowUser('Alice')
    undoTag = () => toggle.mutate({ name: '开源', on: false })
    followFromProfile = () => follow.mutate(true)
    joinFromDirectory = () => membership.mutate({ join: true, node: {
      id: 12, name: '独立开发', slug: 'indie', color: '738142', url: '/n/indie', topic_count: 6,
      post_count: 24, member_count: 3, is_joined: member, is_creator: false, parent_category_id: 0
    } })
    const index = useQuery({ queryKey: ['tag-index', auth.username], queryFn: async () => [{ name: '开源', following: followed }] })
    const memberships = useQuery({ queryKey: ['node-memberships', auth.username], queryFn: async () => member ? ['indie'] : [] })
    const following = useQuery({ queryKey: ['followed-people', auth.username], queryFn: async () => followingAlice ? ['Alice'] : [] })
    return <><DeepLinkHandler /><output>{location.pathname + location.search + location.hash}</output><span data-tag-state={String(index.data?.[0]?.following)} />
      <span data-indie-member={memberships.data?.includes('indie')} data-follows-alice={following.data?.includes('Alice')} />
      <article data-reference-node="indie"><PostContent html={html} /></article>
      <article data-post-number="3"><PostContent html={replyLinks} size="reply" /></article>
      <a href="/guidelines" target="_blank">Guidelines</a><ReferenceCards /></>
  }
  const card = () => document.querySelector<HTMLElement>('[role="dialog"].reference-card')
  const link = (kind: string) => host.querySelector<HTMLAnchorElement>('a[data-post-reference="' + kind + '"]')!
  const hover = (el: Element) => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  const leave = (el: Element, to: Element | null = null) => el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: to }))
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  try {
    root.render(<QueryClientProvider client={client}><MemoryRouter><Screen /></MemoryRouter></QueryClientProvider>)
    await until(() => link('tag'))
    const reply = host.querySelector<HTMLElement>('[data-post-number="3"]')!
    const currentPath = () => host.querySelector('output')!.textContent!
    const sitePage = (path: string) => {
      const route = new URL(currentPath(), 'https://www.nodeloc.com')
      return route.pathname === '/site' && route.searchParams.get('path') === path
    }
    await until(() => reply.querySelector('aside.onebox h3 a'))
    reply.querySelector<HTMLAnchorElement>('aside.onebox h3 a')!.click()
    await until(() => sitePage('/permissions') || browserWindows.length || externalLinks.length)
    check('The permissions preview in a reply opens in the current desktop window',
      sitePage('/permissions') && !browserWindows.length && !externalLinks.length)
    reply.querySelector<HTMLElement>('a > strong')!.click()
    await until(() => currentPath() === '/u/James')
    check('A pasted desktop development link to the reply author opens the native profile', !browserWindows.length && !externalLinks.length)
    reply.querySelector<HTMLAnchorElement>('a[href*="/faq?"]')!.click()
    await until(() => sitePage('/faq?lang=zh#access'))
    check('Links on the bare NodeLoc host preserve their query and fragment in the current window', !browserWindows.length && !externalLinks.length)
    reply.querySelector<HTMLAnchorElement>('a[href$=".gif"]')!.click()
    const lightbox = useLightbox.getState()
    check('A NodeLoc CDN image link in a reply opens the full GIF in the desktop lightbox',
      lightbox.isOpen && lightbox.images[lightbox.index]?.src === gifUrl && !browserWindows.length && !externalLinks.length)
    lightbox.close()
    reply.querySelector<HTMLAnchorElement>('a[href^="https://elsewhere.example"]')!.click()
    check('An external link from a reply still opens in the system browser',
      externalLinks.length === 1 && externalLinks[0] === 'https://elsewhere.example/permissions' && !browserWindows.length && sitePage('/faq?lang=zh#access'))
    const plainLink = host.querySelector<HTMLAnchorElement>('a[href="/guidelines"]')!
    const middleClick = new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    plainLink.dispatchEvent(middleClick)
    await until(() => sitePage('/guidelines'))
    check('A middle click on a plain target=_blank site link also stays in the desktop window',
      middleClick.defaultPrevented && !browserWindows.length && externalLinks.length === 1)
    check('Only resolved references get cards; code, raw links and unresolved names retain their meaning',
      host.querySelectorAll('[data-post-reference]').length === 3 && !!host.querySelector('code')?.textContent?.includes('$indie'))
    check('Self mention highlights regardless of username case', link('user').classList.contains('mn-me'))
    const initial = link('node').querySelector<HTMLElement>('.mn-av')!
    check('The node pill preserves its initial and server color', initial.dataset.letter === '独' && getComputedStyle(initial).backgroundColor === 'rgb(115, 129, 66)')
    hover(link('node')); leave(link('node')); await wait(490)
    check('Passing over a link briefly makes no request', !calls.length && !card())
    hover(link('node')); await until(() => card()?.querySelector('.hc-cover'))
    check('Node preview shows the banner and statistics at 344 px', card()!.offsetWidth === 344 && card()?.textContent?.includes('今日新帖'))
    leave(link('node'), card()); hover(card()!); await wait(260)
    check('Pointer can move into the open card', !!card())
    esc(); await until(() => !card()); hover(link('node')); await until(() => card()?.querySelector('.hc-cover'))
    check('Revisiting a card within a minute reuses its data', calls.filter(c => c.kind === 'node').length === 1)
    esc(); await until(() => !card()); link('user').focus()
    // Electron keeps this test window hidden; deliver the keyboard focus event it would receive when visible.
    if (!document.hasFocus()) link('user').dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await until(() => card()?.querySelector('.hc-user'))
    check('Keyboard focus opens a 376 px user card in the current account and node',
      card()!.offsetWidth === 376 && calls.some(c => c.kind === 'user' && c.node === 'indie' && c.viewer === 'alice'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    check('Tab enters the preview', card()!.contains(document.activeElement))
    esc(); await until(() => !card())
    check('Escape restores focus to the reference', document.activeElement === link('user'))
    hover(link('user')); await until(() => card()?.querySelector('[data-action="status-open"]'))
    card()!.querySelector<HTMLButtonElement>('[data-action="status-open"]')!.click()
    await until(() => document.querySelector('.reference-status-form') && !card())
    const messageInput = document.querySelector<HTMLInputElement>('.reference-status-form label:nth-child(2) input')!
    check('The self card opens the app status editor with the existing status', messageInput.value === '专注')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(messageInput, '读设计稿')
    messageInput.dispatchEvent(new Event('input', { bubbles: true }))
    document.querySelector<HTMLButtonElement>('.reference-status-form button[type=submit]')!.click()
    await until(() => statusSave && !document.querySelector('.reference-status-form'))
    hover(link('user')); await until(() => card()?.querySelector('.hc-status')?.textContent === '读设计稿')
    check('Saved status is retrieved on the next hover under the same account', statusSave!.expectedUsername === 'alice')
    esc(); await until(() => !card())
    hover(link('tag')); await until(() => card()?.querySelector('.hc-tag'))
    const bar = card()!.querySelector<HTMLElement>('.hc-bars span')!
    check('Tag preview uses the 308 px layout and its chart, with only safe styles and links',
      card()!.offsetWidth === 308 && bar.style.height === '44%' && !bar.style.position && !card()!.querySelector('[href^="javascript:"]'))
    card()!.querySelector('button')!.click(); await until(() => card()?.querySelector('[aria-pressed=true]'))
    check('Tag follow writes to the canonical tag as the displayed account, then refreshes the card',
      writes.length === 1 && writes[0].expectedUsername === 'alice' && writes[0].method === 'PUT' &&
      writes[0].path === '/api/v1/tags/' + encodeURIComponent('开源') + '/follow')
    check('A follow in the preview also updates the mounted tag index', !!host.querySelector('[data-tag-state=true]'))
    undoTag!()
    await until(() => card()?.querySelector('[aria-pressed=false]') && host.querySelector('[data-tag-state=false]'))
    check('A change from the tag page refreshes an open preview in either language or node scope', writes[1]?.method === 'DELETE')
    failTag = true
    await client.invalidateQueries({ queryKey: ['reference-card', 'alice', 'tag'] })
    await until(() => card() && !card()!.querySelector('.hc-tag'))
    check('A failed access recheck hides cached details and actions', !card()!.textContent?.includes('Account-scoped data'))
    failTag = false
    await client.invalidateQueries({ queryKey: ['reference-card', 'alice', 'tag'] })
    await until(() => card()?.querySelector('.hc-tag'))
    privateTag = false
    client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username: 'bob' })
    await until(() => !card() && !link('user').classList.contains('mn-me'))
    hover(link('tag')); await until(() => card()?.querySelector('.hc-tag'))
    check('Switching account dismisses the original card and fetches under the new identity',
      calls.at(-1)?.viewer === 'bob' && !card()!.textContent?.includes('Account-scoped data'))
    card()!.querySelector('a')!.click(); await until(() => host.querySelector('output')?.textContent?.startsWith('/tag/') && !card())
    check('Card links navigate in the desktop router', true)
    hover(link('node')); await until(() => card()?.querySelector('[data-action="hc-join"][aria-pressed=false]'))
    joinFromDirectory!()
    await until(() => card()?.querySelector('[data-action="hc-join"][aria-pressed=true]') && host.querySelector('[data-indie-member=true]'))
    check('A directory join updates the open node card', writes.at(-1)?.path === '/api/v1/nodes/indie/membership')
    card()!.querySelector<HTMLButtonElement>('[data-action="hc-join"]')!.click()
    await until(() => card()?.querySelector('.ref-confirm'))
    check('Leaving a node requires confirmation before writing', member)
    card()!.querySelector<HTMLButtonElement>('.ref-confirm button')!.click()
    await until(() => card()?.querySelector('[data-action="hc-join"][aria-pressed=false]') && host.querySelector('[data-indie-member=false]'))
    check('Leaving from the card refreshes directory membership under the current account',
      writes.at(-1)?.method === 'DELETE' && writes.at(-1)?.expectedUsername === 'bob')
    esc(); await until(() => !card()); hover(link('user')); await until(() => card()?.querySelector('[data-action="follow-user"]'))
    followFromProfile!()
    await until(() => card()?.querySelector('[data-action="follow-user"][aria-pressed=true]') && host.querySelector('[data-follows-alice=true]'))
    check('A profile follow refreshes the open user card', writes.at(-1)?.path === '/api/v1/users/Alice/follow')
    await useToastStore.getState().toast!.undo!()
    await until(() => card()?.querySelector('[data-action="follow-user"][aria-pressed=false]') && host.querySelector('[data-follows-alice=false]'))
    check('Undo updates both the open user card and the following list', writes.at(-1)?.method === 'DELETE')
    card()!.querySelector<HTMLButtonElement>('[data-action="follow-user"]')!.click()
    await until(() => card()?.querySelector('[data-action="follow-user"][aria-pressed=true]') && host.querySelector('[data-follows-alice=true]'))
    card()!.querySelector<HTMLButtonElement>('[data-action="hc-more"]')!.click()
    await until(() => card()?.querySelector('.ref-confirm'))
    card()!.querySelector<HTMLButtonElement>('.ref-confirm button')!.click()
    await until(() => card()?.querySelector('[data-action="hc-more"][data-on=true]') && host.querySelector('[data-follows-alice=false]'))
    check('Blocking a followed user updates card actions and removes the relationship in the mounted list',
      !!card()?.querySelector('[data-action="follow-user"][aria-pressed=false]') &&
      writes.at(-1)?.path === '/api/v1/users/Alice/block' && writes.at(-1)?.expectedUsername === 'bob')
    return checks
  } finally { root.unmount(); client.clear(); host.remove() }
}
