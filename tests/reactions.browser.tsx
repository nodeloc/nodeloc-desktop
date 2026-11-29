import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { ApiRequest } from '../src/shared/api'
import { AUTH_STATE_KEY, CURRENT_USER_KEY } from '../src/renderer/src/features/account/use-session'
import { useSignInDialog } from '../src/renderer/src/features/account/sign-in-store'
import { VoteControl } from '../src/renderer/src/features/interactions/VoteControl'

export async function runTests(): Promise<string[]> {
  await i18next.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: {} } }, initImmediate: false })
  const passed: string[] = []
  const check = (name: string, condition: unknown): void => {
    if (!condition) throw new Error(name)
    passed.push(name)
  }
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  const until = async (description: string, condition: () => boolean): Promise<void> => {
    const deadline = Date.now() + 4000
    while (!condition()) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}: ${document.body.textContent}`)
      await sleep(10)
    }
  }

  const requests: ApiRequest[] = []
  window.nodeloc = {
    api: {
      request: async (request: ApiRequest) => {
        requests.push(request)
        const match = /^\/api\/v1\/posts\/(77|78)\/vote$/.exec(request.path)
        if (!match || request.method !== 'PUT') throw new Error(`Unexpected API request: ${request.path}`)
        const { value } = request.json as { value: number }
        const reader = match[1] === '77'
        return { ok: true, status: 200, data: {
          upvotes: (reader ? 15 : 0) + Number(value > 0),
          downvotes: (reader ? 3 : 0) + Number(value < 0),
          viewer_vote: value
        } }
      }
    }
  } as unknown as typeof window.nodeloc

  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const username = 'reader'
  client.setQueryData(AUTH_STATE_KEY, { status: 'signedIn', username })
  client.setQueryData([...CURRENT_USER_KEY, username], { id: 5, username })
  client.setQueryData(['points-balance', username], { balance: 0 })
  const permissionKey = ['account-permissions', username]
  client.setQueryData(permissionKey, { permissions: ['votes.down'], limits: {} })

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const base = { score: 0, count: 0, direction: 'none' as const, canVoteUp: true, canVoteDown: true }
  const cases = [
    { postId: 77, orientation: 'horizontal', score: 12, count: 18 },
    { postId: 78, orientation: 'vertical', score: 0, count: 0 }
  ] as const
  const arrow = (postId: number, side: 'up' | 'down') =>
    container.querySelector<HTMLButtonElement>(`[data-post="${postId}"] button[aria-label="vote.${side}"]`)!
  try {
    root.render(
      <QueryClientProvider client={client}>
        {cases.map(({ postId, orientation, score, count }) =>
          <section data-post={postId} key={postId}>
            <VoteControl postId={postId} orientation={orientation} fromFeed={orientation === 'vertical'} base={{ ...base, score, count }} />
          </section>)}
        <section data-post="79"><VoteControl postId={79} authorId={5} base={base} /></section>
        <section data-post="80"><VoteControl postId={80} base={{ ...base, canVoteUp: false, canVoteDown: false }} /></section>
      </QueryClientProvider>
    )
    await until('signed-in vote arrows', () => Boolean(arrow(78, 'down')) && !arrow(78, 'down').disabled)

    for (const { postId, orientation, score } of cases) {
      const up = arrow(postId, 'up')
      const down = arrow(postId, 'down')
      const rail = up.parentElement!
      const middle = up.nextElementSibling
      check(`${orientation} shows only the net score (${score}) between the two arrows`,
        rail.firstElementChild === up && rail.lastElementChild === down && middle?.nextElementSibling === down
        && middle.textContent === String(score) && middle.children.length === 0 && rail.textContent === String(score))
      for (const target of [up, down]) {
        target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body }))
        target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))
        await sleep(450)
        check(`${orientation} hovering ${target.getAttribute('aria-label')} past 350ms opens no picker and makes no API request`,
          !document.querySelector('[role="menu"], [role="menuitem"], [role="dialog"], [role="tooltip"]')
          && document.body.querySelectorAll('button').length === 8 && requests.length === 0)
        target.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))
        target.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
      }
    }

    for (const { postId, orientation, score } of cases) {
      const up = arrow(postId, 'up')
      const down = arrow(postId, 'down')
      for (const [side, value] of [['up', 1], ['down', -1], ['down', 0], ['up', 1], ['up', 0]] as const) {
        const before = requests.length
        arrow(postId, side).click()
        await until(`${orientation} ${side} -> ${value}`, () => requests.length === before + 1 && !up.disabled && !down.disabled
          && up.getAttribute('aria-pressed') === String(value > 0) && down.getAttribute('aria-pressed') === String(value < 0))
        const request = requests[before]
        const payload = request.json as Record<string, unknown>
        check(`${orientation} ${side} sends ${value} to the v1 vote endpoint without emoji and displays ${score + value}`,
          request.method === 'PUT' && request.path === `/api/v1/posts/${postId}/vote` && !('emoji' in payload)
          && payload.value === value && payload.from === (orientation === 'vertical' ? 'feed' : undefined)
          && Object.keys(payload).every(key => key === 'value' || key === 'from')
          && up.nextElementSibling?.textContent === String(score + value))
      }
    }

    const voteCount = requests.length
    for (const [postId, reason] of [[79, 'own post'], [80, 'post without voting permission']] as const) {
      for (const side of ['up', 'down'] as const) {
        const target = arrow(postId, side)
        target.click()
        check(`${reason} disables ${side} and sends no vote`, target.disabled && requests.length === voteCount)
      }
    }
    client.setQueryData(permissionKey, { permissions: [], limits: {} })
    await until('votes.down revocation', () => arrow(77, 'down').disabled)
    arrow(77, 'down').click()
    check('Revoking votes.down disables only the down arrow and sends no vote', !arrow(77, 'up').disabled && requests.length === voteCount)

    client.setQueryData(AUTH_STATE_KEY, { status: 'signedOut' })
    await until('guest down arrow', () => !arrow(77, 'down').disabled)
    for (const side of ['up', 'down'] as const) {
      useSignInDialog.getState().hide()
      arrow(77, side).click()
      await until(`guest ${side} sign-in prompt`, () => useSignInDialog.getState().open)
      check(`Guest ${side} opens sign-in and sends no vote`, requests.length === voteCount)
      await sleep(0)
      await until('guest arrows ready', () => !arrow(77, 'up').disabled && !arrow(77, 'down').disabled)
    }
  } finally {
    root.unmount()
    useSignInDialog.getState().hide()
    client.clear()
    container.remove()
  }
  return passed
}
