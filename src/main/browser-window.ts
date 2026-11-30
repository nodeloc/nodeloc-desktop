import {
  BrowserWindow,
  Menu,
  WebContentsView,
  clipboard,
  nativeTheme,
  session,
  webContents,
  type MenuItemConstructorOptions,
  type Rectangle
} from 'electron'
import { canonicalSiteUrl, SESSION_PARTITION } from '@shared/site'
import { desktopSiteTarget, siteUrlToRoute } from '@shared/routes'
import { siteAttachmentKind } from '@shared/site-attachment'
import { nativeReviewRoute, siteAdminRoute } from '@shared/review-route'
import { IpcChannel } from '@shared/bridge'
import { openExternalSafely } from './ipc'
import { strings } from './strings'

const WEB_PROTOCOLS = new Set(['http:', 'https:'])

function isWebUrl(value: string): boolean {
  try {
    return WEB_PROTOCOLS.has(new URL(value).protocol)
  } catch {
    return false
  }
}

export interface InAppBrowserOptions {
  appIcon: string
  origin: string
  ensureSiteSession: () => Promise<void>
  openSiteLink: (url: string, owner?: BrowserWindow) => boolean
}

export interface DesktopAppWindowOptions {
  key: string
  name: string
  url: string
  fallbackUrl?: string
}

interface ViewPlacement {
  viewId: string
  bounds: Rectangle
  visible: boolean
}

interface EmbeddedAppViewOptions extends ViewPlacement {
  installId: number
  fallbackUrl?: string
}

/**
 * In-app browser for forum pages without a native screen (and anything else
 * the user opens here). Site pages share an isolated partition with an
 * HttpOnly session cookie. Remote pages have no preload access.
 */
export class InAppBrowser {
  private window: BrowserWindow | null = null
  private readonly appWindows = new Map<string, BrowserWindow>()
  private readonly appFallbacks = new Map<number, { directUrl: string; fallbackUrl: string }>()
  private readonly embeddedApps = new Map<string, { owner: BrowserWindow; view: WebContentsView; viewId: string; canLoad?: () => boolean }>()
  private readonly observedOwners = new Set<number>()

  constructor(private readonly options: InAppBrowserOptions) {
    // A blocks app has no webview route. When an inline embed does not tell us
    // its surface, a 404 here falls back to the post that hosts the blocks UI.
    session.fromPartition(SESSION_PARTITION).webRequest.onCompleted(
      { urls: [`${this.options.origin}/apps/installs/*/webview`] },
      (details) => {
        if (details.resourceType !== 'mainFrame' || details.webContentsId == null) return
        const fallback = this.appFallbacks.get(details.webContentsId)
        if (!fallback || new URL(details.url).pathname !== new URL(fallback.directUrl).pathname) return
        if (details.statusCode >= 400) {
          this.appFallbacks.delete(details.webContentsId)
          const contents = details.webContents ?? webContents.fromId(details.webContentsId)
          if (contents && !contents.isDestroyed()) loadContents(contents, fallback.fallbackUrl)
        } else if (details.statusCode >= 200 && details.statusCode < 300) {
          this.appFallbacks.delete(details.webContentsId)
        }
      }
    )
  }

  open(url: string): boolean {
    if (!isWebUrl(url)) return false
    if (this.options.openSiteLink(url)) return true

    if (!this.window || this.window.isDestroyed()) {
      this.window = this.create()
    }
    const window = this.window
    void this.navigate(window, url)
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
    return true
  }

  /** Opens a game/applet as a first-class desktop window, without browser chrome or preload access. */
  openApp(options: DesktopAppWindowOptions): boolean {
    if (!isWebUrl(options.url) || new URL(options.url).origin !== this.options.origin) return false
    if (options.fallbackUrl && (!isWebUrl(options.fallbackUrl) || new URL(options.fallbackUrl).origin !== this.options.origin)) {
      return false
    }

    let window = this.appWindows.get(options.key)
    if (!window || window.isDestroyed()) {
      window = this.createAppWindow(options.key, options.name)
      this.appWindows.set(options.key, window)
    }
    if (options.fallbackUrl) {
      this.appFallbacks.set(window.webContents.id, { directUrl: options.url, fallbackUrl: options.fallbackUrl })
    }
    void this.navigate(window, options.url)
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
    return true
  }

  async mountAppView(owner: BrowserWindow, options: EmbeddedAppViewOptions): Promise<boolean> {
    const directUrl = `${this.options.origin}/apps/installs/${options.installId}/webview`
    return this.mountView(owner, options, directUrl, view => {
      if (options.fallbackUrl) {
        this.appFallbacks.set(view.webContents.id, { directUrl, fallbackUrl: options.fallbackUrl })
      }
      this.guardAppContents(view.webContents, url => loadContents(view.webContents, url), owner)
    })
  }

  async mountSiteView(owner: BrowserWindow, options: ViewPlacement & { url: string }, sameAccount: () => boolean): Promise<boolean> {
    const initial = canonicalSiteUrl(options.url)
    if (!initial || initial.origin !== this.options.origin || siteAdminRoute(initial) || nativeReviewRoute(initial) || !sameAccount()) return false
    return this.mountView(owner, options, initial.href, view => {
      const contents = view.webContents
      // A web-only page keeps its own forms, redirects and history. Desktop destinations
      // leave the view through its owning renderer, including in a popped-out window.
      const leaveView = (href: string): boolean => {
        if (!sameAccount() || owner.isDestroyed()) return true
        const site = desktopSiteTarget(href)
        if (!site) {
          openExternalSafely(href)
          return true
        }
        if (siteUrlToRoute(site) || siteAttachmentKind(site)) {
          owner.webContents.send(IpcChannel.deepLink, site.href)
          return true
        }
        if (site.href !== href) {
          loadContents(contents, site.href)
          return true
        }
        return false
      }
      contents.setWindowOpenHandler(({ url }) => {
        if (!leaveView(url)) loadContents(contents, url)
        return { action: 'deny' }
      })
      contents.on('will-navigate', (event, url) => {
        if (leaveView(url)) event.preventDefault()
      })
      contents.on('will-redirect', event => {
        if (event.isMainFrame && leaveView(event.url)) event.preventDefault()
      })
      const trackLocation = (href: string) => {
        const url = canonicalSiteUrl(href)
        if (sameAccount() && !owner.isDestroyed() && url) {
          owner.webContents.send(IpcChannel.siteLocation, options.viewId, url.pathname + url.search + url.hash)
        }
      }
      contents.on('did-navigate', (_event, url) => trackLocation(url))
      contents.on('did-navigate-in-page', (_event, url, isMainFrame) => { if (isMainFrame) trackLocation(url) })
    }, sameAccount)
  }

  async mountAdminView(owner: BrowserWindow, options: ViewPlacement & { url: string }, sameAccount: () => boolean): Promise<boolean> {
    if (!isWebUrl(options.url) || new URL(options.url).origin !== this.options.origin ||
        !siteAdminRoute(options.url) || nativeReviewRoute(options.url) || !sameAccount()) return false

    return this.mountView(owner, options, options.url, view => {
      const contents = view.webContents
      const withinSite = (url: string) => isWebUrl(url) && new URL(url).origin === this.options.origin
      const handOff = (url: string) => {
        if (!sameAccount()) return true
        const target = desktopSiteTarget(url)
        if (!target) return false
        if (nativeReviewRoute(target)) return this.options.openSiteLink(target.href, owner)
        if (!siteAdminRoute(target) || !withinSite(url)) {
          owner.webContents.send(IpcChannel.deepLink, target.href)
          return true
        }
        return false
      }
      contents.setWindowOpenHandler(({ url }) => {
        if (!handOff(url)) {
          if (withinSite(url)) loadContents(contents, url)
          else openExternalSafely(url)
        }
        return { action: 'deny' }
      })
      contents.on('will-navigate', (event, url) => {
        if (handOff(url) || !withinSite(url)) event.preventDefault()
      })
      contents.on('will-redirect', event => {
        if (event.isMainFrame && (handOff(event.url) || !withinSite(event.url))) event.preventDefault()
      })
      const trackLocation = (url: string) => {
        if (handOff(url)) return
        const route = siteAdminRoute(url)
        if (route) owner.webContents.send(IpcChannel.adminLocation, options.viewId, route)
      }
      contents.on('did-navigate', (_event, url) => trackLocation(url))
      contents.on('did-navigate-in-page', (_event, url, isMainFrame) => { if (isMainFrame) trackLocation(url) })
    }, sameAccount)
  }

  private async mountView(owner: BrowserWindow, options: ViewPlacement, url: string,
    configure: (view: WebContentsView) => void, canLoad?: () => boolean): Promise<boolean> {
    if (owner.isDestroyed()) return false
    this.unmountAppView(owner, options.viewId)
    const view = new WebContentsView({
      webPreferences: {
        partition: SESSION_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: true
      }
    })
    const key = embeddedKey(owner, options.viewId)
    this.embeddedApps.set(key, { owner, view, viewId: options.viewId, canLoad })
    owner.contentView.addChildView(view)
    view.setBounds(options.bounds)
    view.setVisible(options.visible)

    configure(view)
    if (!this.observedOwners.has(owner.id)) {
      this.observedOwners.add(owner.id)
      owner.once('closed', () => this.destroyOwnerViews(owner))
    }
    try {
      await this.options.ensureSiteSession()
      if (owner.isDestroyed() || this.embeddedApps.get(key)?.view !== view || view.webContents.isDestroyed()) return false
      if (canLoad && !canLoad()) {
        this.unmountAppView(owner, options.viewId)
        return false
      }
      if (canLoad) {
        await view.webContents.loadURL(url)
        if (this.embeddedApps.get(key)?.view !== view || owner.isDestroyed() || view.webContents.isDestroyed()) return false
        if (!canLoad()) {
          this.unmountAppView(owner, options.viewId)
          return false
        }
      } else loadContents(view.webContents, url)
      return true
    } catch {
      if (this.embeddedApps.get(key)?.view === view) this.unmountAppView(owner, options.viewId)
      return false
    }
  }

  updateAppView(owner: BrowserWindow, viewId: string, bounds: Rectangle, visible: boolean, fullscreen = false): boolean {
    const entry = this.embeddedApps.get(embeddedKey(owner, viewId))
    if (!entry || entry.owner !== owner || entry.view.webContents.isDestroyed()) return false
    entry.view.setBounds(bounds)
    entry.view.setVisible(visible)
    if (fullscreen) owner.contentView.addChildView(entry.view, owner.contentView.children.length)
    return true
  }

  closeInactiveAccountViews(): void {
    for (const { owner, viewId, canLoad } of this.embeddedApps.values()) {
      if (canLoad && !canLoad()) this.unmountAppView(owner, viewId)
    }
  }

  unmountAppView(owner: BrowserWindow, viewId: string): void {
    const key = embeddedKey(owner, viewId)
    const entry = this.embeddedApps.get(key)
    if (!entry || entry.owner !== owner) return
    this.embeddedApps.delete(key)
    this.appFallbacks.delete(entry.view.webContents.id)
    if (!owner.isDestroyed()) owner.contentView.removeChildView(entry.view)
    if (!entry.view.webContents.isDestroyed()) entry.view.webContents.close()
  }

  private async navigate(window: BrowserWindow, url: string): Promise<void> {
    if (new URL(url).origin === this.options.origin) {
      try {
        await this.options.ensureSiteSession()
      } catch {
        return
      }
    }
    if (!window.isDestroyed()) load(window, url)
  }

  private create(): BrowserWindow {
    const window = new BrowserWindow({
      width: 1180,
      height: 820,
      minWidth: 480,
      minHeight: 360,
      title: 'NodeLoc',
      icon: this.options.appIcon,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0B0F0E' : '#FFFFFF',
      webPreferences: {
        partition: SESSION_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: true
      }
    })
    if (process.platform !== 'darwin') window.setIcon(this.options.appIcon)

    const contents = window.webContents
    contents.setWindowOpenHandler(({ url }) => {
      if (this.options.openSiteLink(url)) return { action: 'deny' }
      if (isWebUrl(url)) load(window, url)
      else openExternalSafely(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event, url) => {
      if (this.options.openSiteLink(url)) {
        event.preventDefault()
        return
      }
      if (isWebUrl(url)) return
      event.preventDefault()
      openExternalSafely(url)
    })
    contents.on('will-redirect', (event) => {
      if (event.isMainFrame && this.options.openSiteLink(event.url)) event.preventDefault()
    })
    contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (isMainFrame) this.options.openSiteLink(url)
    })
    contents.on('page-title-updated', (_event, title) => window.setTitle(title ? `${title} · NodeLoc` : 'NodeLoc'))

    if (process.platform !== 'darwin') window.setMenu(Menu.buildFromTemplate(this.menuTemplate(window)))
    window.on('closed', () => {
      if (this.window === window) this.window = null
    })
    return window
  }

  private createAppWindow(key: string, name: string): BrowserWindow {
    const window = new BrowserWindow({
      width: 1040,
      height: 780,
      minWidth: 480,
      minHeight: 360,
      show: false,
      title: `${name} · NodeLoc`,
      icon: this.options.appIcon,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#0B0F0E' : '#FFFFFF',
      autoHideMenuBar: true,
      webPreferences: {
        partition: SESSION_PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: true
      }
    })
    if (process.platform !== 'darwin') window.setIcon(this.options.appIcon)

    const contents = window.webContents
    this.guardAppContents(contents, (url) => load(window, url))
    if (process.platform !== 'darwin') window.setMenu(null)
    window.on('closed', () => {
      this.appWindows.delete(key)
      this.appFallbacks.delete(contents.id)
    })
    return window
  }

  private guardAppContents(contents: Electron.WebContents, navigate: (url: string) => void, owner?: BrowserWindow): void {
    const openLink = (url: string) => {
      if (!this.options.openSiteLink(url, owner)) openExternalSafely(url)
    }
    contents.setWindowOpenHandler(({ url }) => {
      if (isWebUrl(url) && new URL(url).origin === this.options.origin) navigate(url)
      else openLink(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event, url) => {
      if (isWebUrl(url) && new URL(url).origin === this.options.origin) return
      event.preventDefault()
      openLink(url)
    })
  }

  private destroyOwnerViews(owner: BrowserWindow): void {
    this.observedOwners.delete(owner.id)
    for (const [key, entry] of this.embeddedApps) {
      if (entry.owner !== owner) continue
      this.embeddedApps.delete(key)
      this.appFallbacks.delete(entry.view.webContents.id)
      if (!entry.view.webContents.isDestroyed()) entry.view.webContents.close()
    }
  }

  private menuTemplate(window: BrowserWindow): MenuItemConstructorOptions[] {
    const contents = window.webContents
    const history = contents.navigationHistory
    return [
      {
        label: strings.browser.navigation,
        submenu: [
          { label: strings.browser.back, accelerator: 'Alt+Left', click: () => history.canGoBack() && history.goBack() },
          { label: strings.browser.forward, accelerator: 'Alt+Right', click: () => history.canGoForward() && history.goForward() },
          { label: strings.browser.reload, accelerator: 'F5', click: () => contents.reload() },
          { type: 'separator' },
          { label: strings.browser.openExternal, accelerator: 'Ctrl+Shift+O', click: () => openExternalSafely(contents.getURL()) },
          { label: strings.browser.copyLink, accelerator: 'Ctrl+Shift+C', click: () => clipboard.writeText(contents.getURL()) },
          { type: 'separator' },
          { label: strings.browser.close, accelerator: 'Ctrl+W', click: () => window.close() }
        ]
      },
      {
        label: strings.browser.view,
        submenu: [
          { label: strings.browser.zoomIn, accelerator: 'Ctrl+=', click: () => contents.setZoomLevel(contents.getZoomLevel() + 0.5) },
          { label: strings.browser.zoomOut, accelerator: 'Ctrl+-', click: () => contents.setZoomLevel(contents.getZoomLevel() - 0.5) },
          { label: strings.browser.actualSize, accelerator: 'Ctrl+0', click: () => contents.setZoomLevel(0) }
        ]
      }
    ]
  }
}

/** A navigation replaced by the next one rejects with ERR_ABORTED; that's expected. */
function load(window: BrowserWindow, url: string): void {
  window.loadURL(url).catch(() => undefined)
}

function loadContents(contents: Electron.WebContents, url: string): void {
  contents.loadURL(url).catch(() => undefined)
}

function embeddedKey(owner: BrowserWindow, viewId: string): string {
  return `${owner.id}:${viewId}`
}
