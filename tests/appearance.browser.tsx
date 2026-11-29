import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { PALETTE_PRESETS } from '../src/shared/appearance-palette'
import type { ApiRequest } from '../src/shared/api'
import type { AuthState, WindowColors } from '../src/shared/bridge'
import i18n, { i18nReady } from '../src/renderer/src/i18n'
import { AUTH_STATE_KEY } from '../src/renderer/src/features/account/use-session'
import { AppearanceSettings } from '../src/renderer/src/features/settings/AppearanceSettings'
import appearanceStyles from '../src/renderer/src/features/settings/AppearanceSettings.module.css'
import { Avatar } from '../src/renderer/src/components/Avatar'
import { Button, IconButton } from '../src/renderer/src/components/Button'
import { Dialog } from '../src/renderer/src/components/Dialog'
import { MarkdownEditor } from '../src/renderer/src/features/composer/MarkdownEditor'
import { ChatComposer } from '../src/renderer/src/features/chat/ChatComposer'
import { PostContent } from '../src/renderer/src/features/content/PostContent'
import { useVisitedTopics } from '../src/renderer/src/features/feed/visited-store'
import { formatRelativeTime } from '../src/renderer/src/lib/format'
import { TopicItem } from '../src/renderer/src/features/feed/TopicItem'
import { ReadingModeSwitch } from '../src/renderer/src/features/feed/ReadingModeSwitch'
import { useEffectiveReadingMode } from '../src/renderer/src/features/feed/reading-mode-store'
import { useAppearance } from '../src/renderer/src/styles/use-appearance'
import { useReaderLayout } from '../src/renderer/src/features/reader/reader-store'
import type { TopicListItem } from '../src/renderer/src/api/types'
import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18n.changeLanguage('zh-CN')
  let auth: AuthState = { status: 'signedIn', username: 'alice' }
  const server = {
    palette_light: { scheme: 'paper', custom: null },
    palette_dark: { scheme: 'nord', custom: null }
  } as Record<string, { scheme: string; custom: unknown }>
  const writes: Array<Record<string, unknown>> = []
  const chrome: WindowColors[] = []
  let rejectNext = false
  window.nodeloc = {
    app: { getInfo: async () => ({ themeSource: 'light' }) },
    auth: { getState: async () => auth },
    theme: { setWindowColors: async (colors: WindowColors) => { chrome.push(colors) } },
    api: { request: async (req: ApiRequest) => {
      let data: unknown = {}
      if (req.path === '/api/v1/palettes') data = PALETTE_PRESETS
      if (req.path === '/api/v1/me/settings') {
        if (req.method === 'PUT') {
          const patch = req.json as Record<string, { scheme: string; custom: unknown } | string>
          writes.push(patch)
          if (rejectNext) {
            rejectNext = false
            return { ok: false, error: { kind: 'network' } }
          }
          for (const [key, value] of Object.entries(patch)) {
            server[key] = typeof value === 'string' ? { ...server[key], scheme: value } : value
          }
        }
        data = { settings: structuredClone(server) }
      }
      if (req.path === '/api/v1/me/permissions') data = { permissions: [], limits: {} }
      if (req.path === '/api/v1/me') data = { user: { id: 1, username: 'alice', role: 'user', trust_level: 1 } }
      return { ok: true, status: 200, data }
    } }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(AUTH_STATE_KEY, auth)
  const host = document.createElement('div')
  document.body.append(host)
  let renderError = ''
  const root = createRoot(host, { onUncaughtError: error => { renderError = String(error) } })
  const html = document.documentElement
  const reports: string[] = []
  const wait = async (label: string, check: () => boolean) => {
    for (let i = 0; i < 150 && !check(); i++) await new Promise(resolve => setTimeout(resolve, 15))
    if (!check()) throw Error(`${label} (palettes=${html.dataset.paletteLight}/${html.dataset.paletteDark}, background=${token('--bg')}, chrome=${JSON.stringify(chrome.at(-1))}, error=${renderError}, page=${host.innerText.slice(0, 160)})`)
    reports.push(label)
  }
  function choose(group: string, value: string): void {
    const control = host.querySelector<HTMLInputElement>(`[aria-label="${group}"] input[type=radio][value="${value}"]`)
    if (!control || control.disabled) throw Error('Unavailable option: ' + group + '/' + value)
    control.click()
  }
  function editColor(input: HTMLInputElement, value: string): void {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  }
  const token = (name: string) => getComputedStyle(html).getPropertyValue(name).trim().toUpperCase()
  const light = !matchMedia('(prefers-color-scheme: dark)').matches
  const covers = ['tomato', 'navy'].map(fill =>
    'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${fill}"/></svg>`))
  const topic: TopicListItem = { id: 1, slug: 'palette', title: 'Palette test topic', posts_count: 3, reply_count: 2,
    views: 1, like_count: 0, created_at: '2026-01-01T00:00:00Z', pinned: true, unseen: true,
    excerpt: 'Two images from the community', topic_images: covers, image_url: covers[0],
    op_post_id: 41, op_vote_score: 7, special: { kind: 'poll', status: 'open' }, tags: ['design'],
    last_poster_username: 'tester', last_posted_at: '2026-11-29T00:00:00Z' }
  function App() {
    useAppearance()
    const mode = useEffectiveReadingMode('expanded')
    return <><AppearanceSettings /><main style={{ width: 680 }}><ReadingModeSwitch currentMode={mode} />
      <TopicItem topic={topic} mode={mode} author={{ id: 2, username: 'River', avatar_template: '' }} />
      <TopicItem topic={{ ...topic, id: 2, topic_images: [], image_url: undefined }} mode={mode} /></main>
      <div id="visual-controls"><header><Button>Toolbar</Button><IconButton label="Tool">+</IconButton></header>
        <Avatar username="River" /><div data-post-number="1"><PostContent html="<p>Post</p>" size="body" /></div>
        <div data-post-number="2"><PostContent html="<p>Reply</p>" size="reply" /></div></div></>
  }
  try {
    root.render(<QueryClientProvider client={client}><MemoryRouter><App /></MemoryRouter></QueryClientProvider>)
    await wait('Hydrates the two account schemes and applies the active mode to window chrome', () =>
      html.dataset.paletteLight === 'paper' && html.dataset.paletteDark === 'nord'
      && token('--bg') === (light ? '#FAF5EA' : '#2E3440') && chrome.at(-1)?.header === token('--header-bg'))
    const peer = document.createElement('iframe')
    peer.hidden = true
    document.body.append(peer)
    try {
      const peerStorage = peer.contentWindow!.localStorage
      const key = useReaderLayout.persist.getOptions().name
      peerStorage.setItem(key, JSON.stringify({ state: { fullWidth: true, showInfo: false }, version: 0 }))
      await wait('A reading-width change in another document reaches the open window', () => useReaderLayout.getState().fullWidth)
      useReaderLayout.getState().toggleFullWidth()
      await wait('The other document can read the restored default width', () => JSON.parse(peerStorage.getItem(key)!).state.fullWidth === false)
    } finally {
      peer.remove()
    }
    const samples = host.querySelector('#visual-controls')!
    const avatar = samples.querySelector<HTMLElement>('span[aria-hidden]')!
    const tint = getComputedStyle(avatar).backgroundColor
    choose('配色方案', 'snow')
    await wait('Preset selection writes only the light scheme', () =>
      server.palette_light.scheme === 'snow' && Object.keys(writes[0] ?? {}).join() === 'palette_light')
    await wait('Changing the personal palette retains the same user’s avatar background', () =>
      getComputedStyle(avatar).backgroundColor === tint && tint !== 'rgba(0, 0, 0, 0)')
    const editor = host.querySelector('[data-palette-preview]')!
    const darkTab = host.querySelector<HTMLInputElement>('input[aria-label="深色用的配色"]')!
    darkTab.click()
    await wait('Switches the editor to the dark catalog', () => editor.getAttribute('data-edit-mode') === 'dark')
    choose('配色方案', 'mocha')
    await wait('Editing the dark scheme preserves the light palette and previews dark colors', () =>
      server.palette_dark.scheme === 'mocha' && html.dataset.paletteLight === 'snow'
      && editor.getAttribute('data-edit-mode') === 'dark' && getComputedStyle(editor).getPropertyValue('--bg').trim().toUpperCase() === '#1E1E2E')
    host.querySelector<HTMLInputElement>('input[aria-label="浅色用的配色"]')!.click()
    await wait('Returns to the light editor', () => editor.getAttribute('data-edit-mode') === 'light')
    const input = host.querySelector<HTMLInputElement>('input[aria-label="背景的色值"]')!
    editColor(input, 'xyz')
    await wait('Invalid hex stays local and provides validation feedback', () => input.getAttribute('aria-invalid') === 'true' && writes.length === 2)
    editColor(input, 'abc')
    await wait('Custom colors expand shorthand and persist all three inputs together', () =>
      (server.palette_light.custom as { bg?: string })?.bg === '#AABBCC'
      && Object.keys(server.palette_light.custom as object).length === 3 && (!light || token('--bg') === '#AABBCC'))
    rejectNext = true
    choose('配色方案', 'paper')
    await wait('A failed write restores the confirmed choice and shows retry', () =>
      html.dataset.paletteLight === 'custom' && !!host.querySelector('button') && Array.from(host.querySelectorAll('button')).some(b => b.textContent === '重试'))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === '重试')!.click()
    await wait('Retry commits the original selection', () => server.palette_light.scheme === 'paper' && html.dataset.paletteLight === 'paper')
    editColor(input, '#FFFFFF')
    await wait('The white custom background is confirmed', () => (server.palette_light.custom as {bg?: string})?.bg === '#FFFFFF')
    editColor(host.querySelector<HTMLInputElement>('input[aria-label="文字的色值"]')!, '#555555')
    await wait('The secondary contrast warning remains visible when the main text passes', () =>
      !!host.querySelector('[data-low-contrast="false"]')?.textContent?.includes('7.5') &&
      !!host.querySelector('[data-low-contrast="true"]')?.textContent?.includes('3.4'))
    choose('配色方案','paper')
    await wait('Returning to paper restores the account palette', () => server.palette_light.scheme === 'paper')
    const control = samples.querySelector('button')!
    const headingSize = getComputedStyle(control).fontSize
    const body = samples.querySelector('[data-post-number="1"] p')!
    const reply = samples.querySelector('[data-post-number="2"] p')!
    const normalText = parseFloat(getComputedStyle(body).fontSize)
    const normalReply = parseFloat(getComputedStyle(reply).fontSize)
    choose('正文字号', 'large')
    await wait('Post and reply text both enlarge while header text keeps its size', () =>
      parseFloat(getComputedStyle(body).fontSize) > normalText && parseFloat(getComputedStyle(reply).fontSize) > normalReply &&
      getComputedStyle(control).fontSize === headingSize)
    choose('正文字号', 'standard')
    const motion = host.querySelector<HTMLInputElement>('input[role=switch]')!
    motion.click()
    await wait('Reduced motion switches off transitions and remains a local preference', () =>
      html.dataset.reducedMotion === 'true' && parseFloat(getComputedStyle(control).transitionDuration) < 0.001)
    const track = motion.nextElementSibling!.getBoundingClientRect()
    await wait('The settings switch is 46 × 28', () => track.width === 46 && track.height === 28)
    await wait('The header uses a 32 px pill and an 8 px radius icon control', () =>
      control.getBoundingClientRect().height === 32 && getComputedStyle(control).fontSize === '13px' && getComputedStyle(control).fontWeight === '700' &&
      parseFloat(getComputedStyle(control).borderRadius) >= 16 && getComputedStyle(samples.querySelector('header button:nth-child(2)')!).borderRadius === '8px')
    choose('主题列表样式', 'title')
    await wait('Title style renders a navigable topic headline without card metadata', () =>
      host.querySelector('article')?.children.length === 1 && !!host.querySelector('article h2 a'))
    const normalHeight = host.querySelector('article')!.getBoundingClientRect().height
    choose('界面密度', 'compact')
    await wait('Compact density reduces the rendered topic row height', () =>
      html.dataset.density === 'compact' && host.querySelector('article')!.getBoundingClientRect().height < normalHeight)
    choose('主题列表样式', 'card')
    const row = host.querySelector('article')!
    const textOnly = host.querySelector('article[data-topic-id="2"]')!
    const cover = () => Array.from(row.querySelectorAll('img')).find(image => covers.includes(image.getAttribute('src') || ''))
    const selectedMode = () => host.querySelector('button[role="radio"][aria-checked="true"]')?.getAttribute('title')
    await wait('Choosing Card in Appearance selects Card in the feed toolbar and retains its headline, vote rail and row actions', () =>
      selectedMode() === '卡片' && row.firstElementChild!.getBoundingClientRect().width === 44 &&
      getComputedStyle(row.querySelector('h2')!).webkitLineClamp === '1' &&
      !!row.querySelector('[data-kind=poll]') && !!row.querySelector('a[aria-label][href="/t/1"]') &&
      Array.from(row.querySelectorAll('button[aria-pressed]')).some(button => button.textContent?.trim() === '收藏') &&
      !!row.querySelector('button[aria-label="分享"]'))
    await wait('Card displays a large cover below its excerpt and above its actions', () => {
      const image = cover()?.getBoundingClientRect()
      const excerpt = row.querySelector('p')?.getBoundingClientRect()
      const actions = row.querySelector('a[aria-label][href="/t/1"]')?.getBoundingClientRect()
      return !!image && !!excerpt && !!actions && image.width > row.clientWidth * 0.7 &&
        image.height > 180 && image.top >= excerpt.bottom - 1 && actions.top >= image.bottom - 1
    })
    await wait('Text-only topics keep their own bordered card and have no empty media area', () =>
      parseFloat(getComputedStyle(textOnly).borderTopWidth) > 0 && parseFloat(getComputedStyle(textOnly).borderRadius) > 0 &&
      textOnly.getBoundingClientRect().height < row.getBoundingClientRect().height - 160 && !textOnly.querySelector('img'))
    row.querySelector<HTMLButtonElement>('button[aria-label="下一张"]')!.click()
    await wait('The card carousel advances to the next cover in place', () =>
      cover()?.getAttribute('src') === covers[1] && row.textContent?.includes('2/2') === true)
    row.querySelector<HTMLButtonElement>('button[aria-label="上一张"]')!.click()
    await wait('The card carousel returns to the first cover', () =>
      cover()?.getAttribute('src') === covers[0] && row.textContent?.includes('1/2') === true)
    host.querySelector<HTMLButtonElement>('button[role="radio"][title="展开"]')!.click()
    await wait('Expanded uses a side thumbnail and leaves the Card preference available in Appearance', () => {
      const image = cover()?.getBoundingClientRect()
      const headline = row.querySelector('h2')?.getBoundingClientRect()
      const cardOption = host.querySelector<HTMLInputElement>('[aria-label="主题列表样式"] input[value="card"]')!
      return selectedMode() === '展开' && !cardOption.checked && !!image && !!headline &&
        image.width < row.clientWidth / 3 && image.left >= headline.right - 1
    })
    choose('主题列表样式', 'card')
    await wait('Selecting Card directly after Expanded restores the large cover', () =>
      selectedMode() === '卡片' && (cover()?.getBoundingClientRect().width ?? 0) > row.clientWidth * 0.7)
    choose('主题列表样式', 'compact')
    const last = () => row.querySelector<HTMLAnchorElement>('a[href="/u/tester"]')
    await wait('The compact row uses a 36 px avatar, a bold unread headline with leading markers, and a last reply', () =>
      selectedMode() === '紧凑' && !cover() && !!row.querySelector('[style*="36px"]') && getComputedStyle(row.querySelector('h2')!).fontWeight === '700' &&
      row.querySelector('h2')?.children[0]?.getAttribute('data-tone') === 'accent' &&
      row.querySelector('h2')?.children[1]?.getAttribute('data-kind') === 'poll' && !!last()?.offsetWidth)
    useVisitedTopics.getState().markVisited(topic.id)
    await wait('Reading the topic changes its compact headline to weight 500', () => getComputedStyle(row.querySelector('h2')!).fontWeight === '500')
    host.querySelector('main')!.setAttribute('data-topic-split', 'true')
    await wait('Split reading hides compact last replies and ordinary tags', () => last()?.offsetWidth === 0 && row.querySelector<HTMLElement>('a[href="/tag/design"]')?.offsetWidth === 0)
    const now = Date.UTC(2026, 10, 28, 12)
    const age = (days: number) => new Date(now - days * 86_400_000).toISOString()
    await wait('Day seven is relative and day eight uses the calendar date', () =>
      formatRelativeTime(age(7), 'zh-CN', now) === new Intl.RelativeTimeFormat('zh-CN', { numeric:'auto', style:'short' }).format(-7,'day') &&
      formatRelativeTime(age(8), 'zh-CN', now) === new Intl.DateTimeFormat('zh-CN', { month:'short', day:'numeric' }).format(new Date(age(8))))
    const writeCount = writes.length
    auth = { status: 'signedOut' }
    client.setQueryData(AUTH_STATE_KEY, auth)
    await wait('Sign-out restores the separate guest palette', () => html.dataset.paletteLight === 'default' && html.dataset.paletteDark === 'default')
    choose('配色方案', 'mist')
    await wait('Guest edits persist on the device without account writes', () => html.dataset.paletteLight === 'mist' && writes.length === writeCount)
    auth = { status: 'signedIn', username: 'alice' }
    client.setQueryData(AUTH_STATE_KEY, auth)
    await wait('Signing back in restores the account choices', () => html.dataset.paletteLight === 'paper' && html.dataset.paletteDark === 'mocha')
    root.render(<Dialog open title="Confirm" onClose={() => undefined} footer={<Button>Save</Button>}>Details</Dialog>)
    await wait('A shared dialog footer button is 36 px high', () => document.querySelector<HTMLElement>('[role="dialog"] footer button')?.offsetHeight === 36)
    root.render(<QueryClientProvider client={client}><MemoryRouter>
      <MarkdownEditor value="" onChange={() => undefined} placeholder="Reply body" />
      <ChatComposer placeholder="Chat body" onSubmit={() => false} />
      <input aria-label="Topic title" /><textarea aria-label="Description" /><select aria-label="Sort"><option>Latest</option></select>
      <input className={appearanceStyles.hex} aria-label="Invalid value" aria-invalid="true" />
    </MemoryRouter></QueryClientProvider>)
    await wait('The reply and chat editors render their text fields', () => !!host.querySelector('[placeholder="Chat body"]'))
    const replyBody = host.querySelector<HTMLTextAreaElement>('[placeholder="Reply body"]')!
    const replyEditor = replyBody.parentElement!
    const neutralBorder = getComputedStyle(replyEditor).borderTopColor
    const onlyOuterFocus = (field: HTMLElement) => getComputedStyle(field).outlineStyle === 'none' && getComputedStyle(field).boxShadow === 'none'
    const thin = (width: string) => parseFloat(width) > 0 && parseFloat(width) <= 1
    replyBody.focus()
    await wait('The reply body uses its rounded outer border without an inner rectangle', () =>
      document.activeElement === replyBody && onlyOuterFocus(replyBody) && thin(getComputedStyle(replyEditor).borderTopWidth) &&
      getComputedStyle(replyEditor).borderTopColor !== neutralBorder)
    const tool = replyEditor.querySelector('button')!
    tool.focus()
    await wait('A keyboard-focused formatting button has a thin outline and releases the editor border', () =>
      tool.matches(':focus-visible') && thin(getComputedStyle(tool).outlineWidth) && getComputedStyle(replyEditor).borderTopColor === neutralBorder)
    const chatBody = host.querySelector<HTMLTextAreaElement>('[placeholder="Chat body"]')!
    chatBody.focus()
    await wait('The chat composer keeps focus off its inner textarea', () => document.activeElement === chatBody && onlyOuterFocus(chatBody))
    for (const label of ['Topic title', 'Description', 'Sort']) {
      const field = host.querySelector<HTMLElement>(`[aria-label="${label}"]`)!
      field.focus()
      await wait(label + ' uses its field border and soft focus shadow', () =>
        document.activeElement === field && getComputedStyle(field).outlineStyle === 'none' && getComputedStyle(field).boxShadow !== 'none')
    }
    const invalid = host.querySelector<HTMLInputElement>('[aria-invalid="true"]')!
    const errorColor = getComputedStyle(invalid).borderTopColor
    invalid.focus()
    await wait('A focused invalid field keeps its error color', () =>
      getComputedStyle(invalid).borderTopColor === errorColor && getComputedStyle(invalid).outlineStyle === 'none')
    return reports
  } finally {
    root.unmount()
    host.remove()
    client.clear()
  }
}
