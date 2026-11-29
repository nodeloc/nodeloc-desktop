import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import type { ApiRequest } from '../src/shared/api'
import { i18nReady } from '../src/renderer/src/i18n'
import { directChannel } from '../src/renderer/src/features/chat/chat-api'
import { useTimeline } from '../src/renderer/src/features/chat/use-timeline'
import { MessageList } from '../src/renderer/src/features/chat/MessageList'
import { MessageItem } from '../src/renderer/src/features/chat/MessageItem'
import { Lightbox } from '../src/renderer/src/features/media/Lightbox'
import { ChatComposer } from '../src/renderer/src/features/chat/ChatComposer'
import { UnreadBadge } from '../src/renderer/src/features/chat/ChannelAvatar'
import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'

export async function runTests() {
  await i18nReady
  const passed: string[] = []
  const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
  const until = async (label: string, predicate: () => boolean) => {
    const limit = Date.now() + 4500
    while (!predicate()) {
      if (Date.now() >= limit) throw Error(label + ' (scrollTop ' + scroller()?.scrollTop + ', scrollHeight ' + scroller()?.scrollHeight + ')')
      await wait(15)
    }
    passed.push(label)
  }
  const channel = directChannel('alice')
  channel.id = 7
  const noop = () => {}
  const actions = { reply: noop, requestDelete: noop, discard: noop, retry: noop, jumpTo: noop }
  const requests: ApiRequest[] = []
  const savedFiles: string[] = []
  const externalLinks: string[] = []
  let realtime: (data: unknown) => void = noop
  let newest = 800
  let releaseHistory = noop
  const wire = (id: number) => ({ id, html: '<p>Message ' + id + '</p>', sender: 'alice', from_me: false, created_at: '2026-11-20T11:00:00Z' })
  window.nodeloc = {
    shell: {
      saveFile: async (url: string) => { savedFiles.push(url); return true },
      openExternal: async (url: string) => { externalLinks.push(url); return true }
    },
    auth: { getState: async () => ({ status: 'signedOut' }) },
    cache: { read: async () => null, write: async () => {} },
    realtime: { subscribe: noop, unsubscribe: noop },
    events: { onRealtime: (listener: (event: unknown) => void) => { realtime = data => listener({ channel: '/chat', data }); return noop } },
    api: { request: async (req: ApiRequest) => {
      requests.push(req)
      let data: unknown = {}
      if (req.path.endsWith('/messages/alice')) {
        const after = Number(req.query?.after ?? 0)
        if (after === 61) await new Promise<void>(done => { releaseHistory = done })
        const before = Number(req.query?.before || newest + 1)
        const start = after ? after + 1 : Math.max(1, before - 50)
        let messages = Array.from({ length: 50 }, (_, i) => start + i).filter(id => id <= newest && id < before).map(wire)
        if (!after) messages = messages.reverse()
        data = { messages, conversation_id: 7, next_before: start > 1 ? start : null, unread_count: 0, last_read_id: 10 }
      } else if (req.path.endsWith('mention-candidates')) data = { users: [{ username: 'alice' }] }
      else if (req.path.endsWith('emojis')) data = { emojis: {} }
      return { ok: true, data }
    } }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const host = document.createElement('div')
  host.style.cssText = 'display:flex;flex-direction:column;width:720px;height:400px'
  document.body.append(host)
  const root = createRoot(host)
  const scroller = () => host.querySelector<HTMLElement>('[data-testid="virtuoso-scroller"]')
  const lastVisible = () => {
    const last = host.querySelector<HTMLElement>('[data-message-id="' + newest + '"]')
    const viewport = scroller()
    return !!last && !!viewport && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 4 &&
      last.getBoundingClientRect().bottom <= viewport.getBoundingClientRect().bottom + 1
  }
  let fetchFuture = noop
  function Screen() {
    const timeline = useTimeline({ channelId: 7, peer: 'alice', targetMessageId: 12 })
    fetchFuture = timeline.loadFuture
    return timeline.status === 'ready' && <MessageList timeline={timeline} channel={channel} inThread={false} highlightId={12} actions={actions} onAtBottomChange={noop} />
  }
  try {
    root.render(<QueryClientProvider client={client}><MemoryRouter><Screen /></MemoryRouter></QueryClientProvider>)
    await until('The historic permalink opens around its message', () => !!host.querySelector('[data-message-id="12"]'))
    fetchFuture()
    await until('A history page is still in flight', () => requests.some(r => Number(r.query?.after) === 61))
    const pill = () => host.querySelector<HTMLButtonElement>('[data-chat-jump-latest]')
    pill()!.click()
    await until('Return to latest requests the cursorless server page and shows its last message', () => requests.some(r => !r.query?.after && !r.query?.before) && lastVisible())
    releaseHistory()
    await until('A late historical page cannot move the jump destination or reopen future pagination', () => lastVisible() && !pill())
    const image = new Image()
    image.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
    image.style.cssText = 'width:10px;height:600px;display:block'
    host.querySelector('[data-message-id="' + newest + '"]')!.append(image)
    await wait(200)
    await until('Late image sizing keeps the end of a tall last message on screen', lastVisible)
    newest++
    realtime({ type: 'new', conversation: 7, sender_name: 'alice' })
    await until('The next realtime message follows the restored live position', lastVisible)
    const viewport = scroller()!
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: -300, bubbles: true }))
    viewport.scrollTop = 0
    await until('Scrolling away exposes the jump control again', () => !!pill())
    newest += 2
    pill()!.click()
    await until('A missed realtime event is recovered even if the local page believed it was current', lastVisible)
    const gif = 'https://static.nodeloc.com/original/94/animation.gif?signature=abc'
    const attachment = {
      id: 7, chat_channel_id: channel.id, message: '', cooked: '', created_at: '2026-11-20T11:00:00Z',
      user: { id: 1, username: 'alice', avatar_template: '' },
      uploads: [
        { id: 1, url: gif },
        { id: 2, url: '/secure-uploads/opaque-id', original_filename: 'report.pdf' },
        { id: 3, url: 'https://external.example/report.pdf', original_filename: 'external.pdf' }
      ]
    }
    root.render(<QueryClientProvider client={client}><MemoryRouter>
      <MessageItem message={attachment} channel={channel} inThread={false} highlighted={false} unreadDivider={false} actions={actions} />
      <Lightbox />
    </MemoryRouter></QueryClientProvider>)
    await until('Chat recognizes a NodeLoc image attachment from its URL alone', () => !!host.querySelector(`button img[src="${gif}"]`))
    host.querySelector<HTMLElement>(`button img[src="${gif}"]`)!.click()
    await until('The NodeLoc image opens at its original URL in the chat lightbox',
      () => !!host.querySelector(`[role="dialog"] img[src="${gif}"]`) && !host.querySelector('[role="dialog"] .lucide-external-link'))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    const fileButton = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label)!
    fileButton('report.pdf').click()
    await until('A chat attachment saves in the desktop app without opening a browser',
      () => savedFiles[0] === 'https://www.nodeloc.com/secure-uploads/opaque-id' && !externalLinks.length)
    fileButton('external.pdf').click()
    await until('Externally hosted chat files still use the system browser', () => externalLinks[0] === 'https://external.example/report.pdf')
    root.render(<QueryClientProvider client={client}><ChatComposer placeholder="Message" onSubmit={() => true} /></QueryClientProvider>)
    await until('Chat exposes file, picture, emoji and mention shortcuts', () => host.querySelectorAll('input[type=file]').length === 2 && host.querySelectorAll('[aria-expanded]').length === 2)
    host.querySelectorAll<HTMLButtonElement>('[aria-expanded]')[0].click()
    await until('An emoji can be inserted in the chat field', () => !!host.querySelector('[role=menuitem]'))
    host.querySelector<HTMLButtonElement>('[role=menuitem]')!.click()
    await until('Choosing an emoji updates the outgoing text', () => !!host.querySelector('textarea')?.value.trim())
    host.querySelectorAll<HTMLButtonElement>('[aria-expanded]')[1].click()
    await until('The mention search opens inside the composer', () => !!host.querySelector('input:not([type=file])'))
    const searchInput = host.querySelector<HTMLInputElement>('input:not([type=file])')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(searchInput, '@ali')
    searchInput.dispatchEvent(new Event('input', { bubbles: true }))
    await until('The mention shortcut loads actual v1 user candidates', () => Array.from(host.querySelectorAll('button')).some(b => b.textContent === '@alice'))
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === '@alice')!.click()
    await until('Selecting a user inserts the mention at the text caret', () => host.querySelector('textarea')?.value.endsWith('@alice ') === true)
    root.render(<><UnreadBadge channel={{ ...channel, tracking: { unread_count: 120, mention_count: 0 } }} />
      <UnreadBadge channel={{ ...channel, chatable_type: 'Category', tracking: { unread_count: 8, mention_count: 0 } }} /></>)
    await until('Direct messages show 99+ and ordinary channel traffic uses an eight-pixel dot', () => host.textContent === '99+' && host.lastElementChild?.getBoundingClientRect().width === 8)
  } finally { root.unmount(); host.remove(); client.clear() }
  return passed
}
