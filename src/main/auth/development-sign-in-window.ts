import { BrowserWindow, session } from 'electron'
import { APP_PROTOCOL } from '@shared/site'
import { isAuthCallback } from './auth-service'

interface Options {
  origin: string
  onCallback: (url: string) => void
  onCancel: () => void
  onError: () => void
}

/** The site returns every native login to the same scheme. Receive it inside the dev instance. */
export class DevelopmentSignInWindow {
  private readonly session = session.fromPartition('nodeloc-development-sign-in')
  private window: BrowserWindow | null = null
  private startUrl = ''

  constructor(private readonly options: Options) {
    // Keep even unmatched nodeloc navigations inside this isolated, in-memory browser session.
    this.session.protocol.handle(APP_PROTOCOL, () => new Response(null, { status: 204 }))
    this.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    this.session.setPermissionCheckHandler(() => false)
    this.session.webRequest.onHeadersReceived((details, respond) => {
      const location = Object.entries(details.responseHeaders ?? {}).find(([key]) => key.toLowerCase() === 'location')?.[1][0]
      const window = this.window
      if (!location || !window || details.webContentsId !== window.webContents.id ||
          details.statusCode < 300 || details.statusCode >= 400) {
        respond({})
        return
      }
      const target = URL.parse(location, details.url)
      if (!target || this.webNavigationAllowed(target)) {
        respond({})
        return
      }
      respond({ cancel: true })
      if (details.resourceType === 'mainFrame' && URL.parse(details.url)?.origin === this.options.origin) {
        this.receive(window, target.href)
      }
    })
  }

  open(url: string): void {
    if (new URL(url).origin !== this.options.origin) throw new Error('Invalid sign-in origin')
    if (this.window && this.startUrl === url) {
      if (this.window.isMinimized()) this.window.restore()
      this.window.show()
      this.window.focus()
      return
    }
    this.close()
    const window = new BrowserWindow({
      width: 800, height: 820, autoHideMenuBar: true,
      title: 'NodeLoc Dev · ' + new URL(url).host,
      webPreferences: { session: this.session, sandbox: true, contextIsolation: true, nodeIntegration: false }
    })
    this.window = window
    this.startUrl = url
    window.setMenu(null)
    const contents = window.webContents
    window.on('page-title-updated', event => event.preventDefault())
    contents.on('did-navigate', (_event, address) => window.setTitle('NodeLoc Dev · ' + new URL(address).host))
    contents.on('will-frame-navigate', event => {
      const target = URL.parse(event.url)
      if (target && this.webNavigationAllowed(target)) return
      event.preventDefault()
      const source = event.initiator ?? event.frame
      if (event.isMainFrame && source === contents.mainFrame && URL.parse(source.url)?.origin === this.options.origin) {
        this.receive(window, event.url)
      }
    })
    // The site's login and provider shortcuts use same-window redirects.
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.once('closed', () => {
      if (this.window !== window) return
      this.window = null
      this.options.onCancel()
    })
    void window.loadURL(url).catch((error: Error & { code?: string }) => {
      if (this.window !== window || error.code === 'ERR_ABORTED') return
      this.close()
      this.options.onError()
    })
  }

  private webNavigationAllowed(target: URL): boolean {
    return target.origin === this.options.origin || target.protocol === 'https:'
  }

  private receive(window: BrowserWindow, url: string): void {
    if (this.window !== window || !isAuthCallback(url)) return
    // Claim the callback before cancelling the navigation can reject loadURL.
    this.window = null
    setImmediate(() => {
      if (!window.isDestroyed()) window.destroy()
    })
    this.options.onCallback(url)
  }

  close(): void {
    const window = this.window
    this.window = null
    window?.destroy()
  }
}
