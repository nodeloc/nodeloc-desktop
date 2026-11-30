import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import type { UpdateState } from '../src/shared/bridge'
import { ToastHost } from '../src/renderer/src/components/ToastHost'
import { useToastStore } from '../src/renderer/src/components/toast-store'
import { SettingsPage } from '../src/renderer/src/features/settings/SettingsPage'
import { UpdateNotifications } from '../src/renderer/src/features/settings/UpdateNotifications'
import i18n, { i18nReady } from '../src/renderer/src/i18n'
import '../src/renderer/src/styles/tokens.css'
import '../src/renderer/src/styles/base.css'

export async function runTests(): Promise<string[]> {
  await i18nReady
  await i18n.changeLanguage('zh-CN')
  let resolveSnapshot!: (state: UpdateState) => void
  const snapshot = new Promise<UpdateState>((resolve) => { resolveSnapshot = resolve })
  const listeners = new Set<(state: UpdateState) => void>()
  const publish = (state: UpdateState) => listeners.forEach((listener) => listener(state))
  let completeCheck!: (state: UpdateState) => void
  let launchedDownload = false
  window.nodeloc = {
    app: { getInfo: async () => ({ version: '0.2.2', isPackaged: true, themeSource: 'system' }) },
    auth: { getState: async () => ({ status: 'signedOut' }) },
    updates: {
      getState: () => snapshot,
      check: () => new Promise<UpdateState>((resolve) => {
        completeCheck = (state) => { publish(state); resolve(state) }
        publish({ status: 'checking' })
      }),
      install: async () => {
        const state = { status: 'installing', version: '0.2.3' } as const
        publish(state)
        return state
      },
      openDownload: async () => { launchedDownload = true }
    },
    events: { onUpdateState: (listener: (state: UpdateState) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    } }
  } as unknown as typeof window.nodeloc
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const host = document.createElement('div')
  document.body.append(host)
  let renderError = ''
  const root = createRoot(host, { onUncaughtError: (error) => { renderError = String(error) } })
  const reports: string[] = []
  const wait = async (label: string, check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 10))
    if (!check()) throw Error(`${label} (error=${renderError}, page=${host.innerText.slice(-240)})`)
    reports.push(label)
  }
  const button = (label: string) => [...host.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)
  const shows = (value: string) => Boolean(host.querySelector('[role="status"]')?.textContent?.includes(value))
  try {
    root.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/settings?tab=about']}>
      <SettingsPage />
    </MemoryRouter></QueryClientProvider>)
    await wait('About shows the installed version and an enabled check button', () =>
      host.innerText.includes('0.2.2') && button('检查更新')?.disabled === false && listeners.size === 1)

    publish({ status: 'downloading', version: '0.2.3', progress: 43 })
    await wait('Background download shows an accessible 43 percent progress bar', () =>
      host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow') === '43' && shows('0.2.3'))
    resolveSnapshot({ status: 'idle' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    await wait('A slow initial snapshot cannot replace newer download progress', () =>
      host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow') === '43')

    publish({ status: 'ready', version: '0.2.3' })
    await wait('A downloaded update offers an install action', () => button('退出并安装')?.disabled === false && shows('0.2.3'))
    button('退出并安装')!.click()
    await wait('Clicking install transitions to the installation state', () => shows('正在安装') && !button('退出并安装'))

    publish({ status: 'manual', version: '0.2.3' })
    await wait('Manual updates show a download button', () => button('前往下载')?.disabled === false && shows('0.2.3'))
    button('前往下载')!.click()
    await wait('The download button opens the official download', () => launchedDownload)

    publish({ status: 'error', error: 'download', version: '0.2.3' })
    await wait('A failed download allows retry and manual download', () =>
      button('重试')?.disabled === false && button('前往下载')?.disabled === false && shows('下载失败'))
    button('重试')!.click()
    await wait('Checking disables the check button until the result arrives', () => button('检查更新')?.disabled === true && shows('正在检查'))
    completeCheck({ status: 'upToDate' })
    await wait('A completed check reports that the current version is up to date', () =>
      button('检查更新')?.disabled === false && shows('已是最新版本'))

    root.render(null)
    await wait('Leaving settings unsubscribes from update progress', () => listeners.size === 0)

    root.render(<MemoryRouter><UpdateNotifications /><ToastHost /></MemoryRouter>)
    await wait('The app subscribes to background updates outside settings', () => listeners.size === 1)
    publish({ status: 'ready', version: '0.2.3' })
    await wait('A background download announces where the update can be installed', () => shows('0.2.3 已下载'))
    useToastStore.getState().dismiss()
    publish({ status: 'ready', version: '0.2.3' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    await wait('Repeated notifications for the same ready version do not reappear', () => !shows('0.2.3'))
    publish({ status: 'manual', version: '0.2.4' })
    await wait('A manual-only release announces where to download it', () => shows('0.2.4 已发布'))
    return reports
  } finally {
    root.unmount()
    useToastStore.getState().dismiss()
    client.clear()
    host.remove()
  }
}
