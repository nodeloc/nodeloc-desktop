import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import { CheckInButton } from '../src/renderer/src/features/account/CheckInButton'
import { useToastStore } from '../src/renderer/src/components/toast-store'

export async function runTests(): Promise<string[]> {
  await i18next.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: {} } } })
  const passed: string[] = []
  const check = (name: string, condition: unknown): void => {
    if (!condition) throw new Error(name)
    passed.push(name)
  }
  const until = async (condition: () => boolean): Promise<void> => {
    const deadline = Date.now() + 3000
    while (!condition()) {
      if (Date.now() > deadline) throw new Error(`Timed out: ${document.body.innerHTML}`)
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  for (const [name, initial, response, completed] of [
    ['success', false, { ok: true, data: { points: 5, balance: 10, day: '2026-11-29' } }, true],
    ['checked in elsewhere', false, { ok: false, error: { kind: 'conflict', status: 409, errorType: 'already_checked_in' } }, true],
    ['checked in before opening', true, null, true],
    ['different conflict', false, { ok: false, error: { kind: 'conflict', status: 409, errorType: 'conflict' } }, false],
    ['forbidden', false, { ok: false, error: { kind: 'forbidden', status: 403, serverMessage: 'Denied' } }, false]
  ] as const) {
    useToastStore.getState().dismiss()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    let writes = 0
    let reads = 0
    window.nodeloc = { api: { request: async (request: { path: string; method?: string }) => {
      if (request.path !== '/api/v1/checkin') throw new Error('Unexpected request: ' + request.path)
      if (!request.method || request.method === 'GET') {
        reads++
        return { ok: true, data: { checked_in_today: initial } }
      }
      check(name + ' sends POST', request.method === 'POST')
      writes++
      return response
    } } } as unknown as typeof window.nodeloc
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
      root.render(<QueryClientProvider client={client}><CheckInButton userId={1} /></QueryClientProvider>)
      await until(() => Boolean(container.querySelector('button')) && reads === 1 && !client.isFetching())
      const button = container.querySelector('button')!
      await until(() => button.disabled === initial)
      check(name + ' shows the check-in icon', Boolean(container.querySelector('.lucide-calendar-heart')))
      button.click()
      if (!initial) {
        await until(() => writes === 1 && Boolean(useToastStore.getState().toast))
        await until(() => Boolean(container.querySelector('.lucide-calendar-heart')) && button.disabled === completed)
      }
      check(name + ' has the correct completion state', button.disabled === completed)
      check(name + ' sends only the requested write', writes === (initial ? 0 : 1))
    } finally {
      root.unmount()
      container.remove()
      client.clear()
    }
  }
  return passed
}
