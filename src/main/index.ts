import { app, BrowserWindow, nativeTheme, powerMonitor, session, type Tray, type WebPreferences } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { IpcChannel, type WindowColors } from '@shared/bridge'
import { deriveDesktopPalette, PALETTE_PRESETS } from '@shared/appearance-palette'
import { SESSION_PARTITION, SITE_ORIGIN } from '@shared/site'
import { desktopSiteTarget } from '@shared/routes'
import appIconPng from '../../resources/icon.png?asset&asarUnpack'
import appIconIco from '../../resources/icon.ico?asset&asarUnpack'
import trayIcon from '../../resources/tray.png?asset&asarUnpack'
import { NodeLocClient } from './api/client'
import { RequestScheduler } from './api/scheduler'
import { AuthService, isAuthCallback } from './auth/auth-service'
import { DevelopmentSignInWindow } from './auth/development-sign-in-window'
import { CredentialStore } from './auth/credential-store'
import { CacheStore } from './cache-store'
import { InAppBrowser } from './browser-window'
import { findDeepLink, registerProtocolClient } from './deep-link'
import { HIDDEN_START_ARG, openExternalSafely, registerIpc } from './ipc'
import { NotificationStream } from './realtime/message-bus'
import { NotificationService } from './realtime/notification-service'
import { SettingsStore } from './settings'
import { createDesktopUpdates } from './desktop-updates'
import { setMainLanguage } from './strings'
import { configureMediaEmbeds } from './media-embeds'
import { isDevelopment, isPackagedBuild } from './environment'
import { createTray, updateTrayLanguage, type TrayActions } from './tray'
import { loadWindowState, titleBarOverlay, trackWindowState } from './window-state'

const windowIcon = process.platform === 'win32' ? appIconIco : appIconPng

const rendererDevUrl = isDevelopment ? process.env['ELECTRON_RENDERER_URL'] : undefined
const rendererIndex = join(__dirname, '../renderer/index.html')

// Electron keys the single-instance lock and stored sign-in to the profile directory.
if (isDevelopment && !app.commandLine.hasSwitch('user-data-dir')) {
  const base = (process.platform === 'win32' && process.env.LOCALAPPDATA) || app.getPath('appData')
  const devProfile = join(base, 'NodeLoc-Desktop-Dev')
  mkdirSync(devProfile, { recursive: true })
  app.setPath('userData', devProfile)
  app.setPath('sessionData', devProfile)
}

let mainWindow: BrowserWindow | null = null
/** Pop-out windows opened through `window:open`. */
const secondaryWindows = new Set<BrowserWindow>()
let tray: Tray | null = null
let auth: AuthService | null = null
let isQuitting = false
let pendingDeepLink = findDeepLink(process.argv)

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  bootstrap()
}

function bootstrap(): void {
  if (process.platform === 'win32') {
    app.setAppUserModelId(isDevelopment ? 'com.nodeloc.desktop.dev' : 'com.nodeloc.desktop')
    // Keep toast activation associated with the same shortcut across upgrades.
    if (!isDevelopment) app.setToastActivatorCLSID('{FDE8C1F0-175C-4CC6-9612-04EB2191EBE5}')
  }
  if (isDevelopment) {
    // Development only: keep painting when the window is covered, so automated
    // screenshots over the remote debugging port don't stall.
    app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
  }
  registerProtocolClient()

  // Launch Services delivers protocol links on macOS before the app is ready.
  app.on('open-url', (event, url) => {
    const link = findDeepLink([url])
    if (!link) return
    event.preventDefault()
    showMainWindow()
    dispatchDeepLink(link)
  })

  app.on('second-instance', (_event, argv) => {
    showMainWindow()
    const link = findDeepLink(argv)
    if (link) dispatchDeepLink(link)
  })

  app.on('before-quit', () => {
    isQuitting = true
    // Otherwise the icon lingers in the notification area until hovered.
    tray?.destroy()
    tray = null
  })

  app.on('web-contents-created', (_event, contents) => {
    // Embedded pages will use WebContentsView; the <webview> tag stays off.
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  void app.whenReady().then(() => {
    configureMediaEmbeds(session.defaultSession, isAppUrl)
    const settings = new SettingsStore()
    nativeTheme.themeSource = settings.get().themeSource
    setMainLanguage(settings.get().language, app.getLocale())
    const trayActions: TrayActions = { show: showMainWindow, quit: () => app.quit() }

    const scheduler = new RequestScheduler(6)
    const client: NodeLocClient = new NodeLocClient({
      origin: SITE_ORIGIN,
      getLanguage: () => {
        const language = settings.get().language
        return language === 'system' ? app.getLocale() : language
      },
      scheduler,
      getCredentials: () => auth?.getCredentials() ?? null,
      onLoggedOut: (token) => auth?.markExpired(token)
    })

    const bus = new NotificationStream(client)
    const notifications = new NotificationService({
      client,
      bus,
      settings,
      origin: SITE_ORIGIN,
      appIcon: appIconPng,
      trayIcon,
      getWindow: () => mainWindow,
      getTray: () => tray,
      openUrl: (url) => {
        showMainWindow()
        mainWindow?.webContents.send(IpcChannel.deepLink, url)
      }
    })
    notifications.on('counts', (counts) => sendToAppWindows(IpcChannel.notificationCounts, counts))

    const credentialStore = new CredentialStore()
    const devLogin = isDevelopment ? new DevelopmentSignInWindow({
      origin: SITE_ORIGIN,
      onCallback: url => {
        showMainWindow()
        dispatchDeepLink(url)
      },
      onCancel: () => auth?.cancel(),
      onError: () => {
        auth?.cancel()
        showMainWindow()
        mainWindow?.webContents.send(IpcChannel.authError, 'network')
      }
    }) : null
    const signedInAuth = new AuthService(credentialStore, SITE_ORIGIN, SESSION_PARTITION, () => client,
      devLogin ? url => devLogin.open(url) : undefined)
    auth = signedInAuth

    restrictPermissions()
    const browser = new InAppBrowser({
      appIcon: windowIcon,
      origin: SITE_ORIGIN,
      openSiteLink,
      ensureSiteSession: () => signedInAuth.syncWebSession()
    })
    signedInAuth.on('changed', (state) => {
      if (state.status !== 'pending') devLogin?.close()
      browser.closeInactiveAccountViews()
      sendToAppWindows(IpcChannel.authChanged, state)
      if (state.status === 'signedIn') void notifications.start(state.username)
      else if (state.status !== 'pending') notifications.stop()
    })
    const cache = new CacheStore()
    const updates = createDesktopUpdates()
    updates.on('state', (state) => sendToAppWindows(IpcChannel.updateState, state))
    let cacheOwner = signedInAuth.state().username
    signedInAuth.on('changed', (state) => {
      // Snapshots belong to one account: drop them on sign-out or when another account signs in.
      if (state.status === 'signedOut' || state.status === 'expired' || (state.status === 'signedIn' && state.username !== cacheOwner)) {
        void cache.clear()
      }
      if (state.status !== 'pending') cacheOwner = state.username
    })
    registerIpc({
      client,
      auth: signedInAuth,
      cache,
      bus,
      notifications,
      settings,
      browser,
      getMainWindow: () => mainWindow,
      isAppUrl,
      onPreferencesChanged: next=>sendToAppWindows(IpcChannel.preferencesChanged,next),
      onLanguageChanged: () => {
        setMainLanguage(settings.get().language, app.getLocale())
        if (tray) updateTrayLanguage(tray, trayActions)
      },
      updates,
      openWindow: (route) => {
        createSecondaryWindow(route)
        return true
      }
    })

    mainWindow = createMainWindow(settings)
    tray = createTray(trayIcon, trayActions)
    if (isPackagedBuild) {
      setTimeout(() => void updates.check(), 5_000).unref()
      setInterval(() => void updates.check(), 8 * 60 * 60 * 1_000).unref()
    }

    app.on('activate', () => {
      if (mainWindow) showMainWindow()
      else mainWindow = createMainWindow(settings)
    })

    // Reopen the event stream when the system wakes.
    powerMonitor.on('resume', () => bus.reconnect())

    void signedInAuth.verifyStoredSession()
    const storedAuth = signedInAuth.state()
    if (storedAuth.status === 'signedIn') void notifications.start(storedAuth.username)
  })
}

function createMainWindow(settings: SettingsStore): BrowserWindow {
  const state = loadWindowState()
  const colors = chromeColors()

  const window = new BrowserWindow({
    ...state.bounds,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'NodeLoc',
    icon: windowIcon,
    backgroundColor: colors.background,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : titleBarOverlay(colors),
    webPreferences: appWebPreferences()
  })
  // The macOS Dock uses the app bundle icon.
  if (process.platform !== 'darwin') window.setIcon(windowIcon)

  trackWindowState(window)

  window.once('ready-to-show', () => {
    // Started by the login item: stay in the tray until opened.
    if (process.argv.includes(HIDDEN_START_ARG)) return
    if (state.maximized) window.maximize()
    window.show()
  })

  window.on('close', (event) => {
    if (!isQuitting && settings.get().closeToTray) {
      event.preventDefault()
      window.hide()
    }
  })

  window.on('closed', () => {
    mainWindow = null
    // Closing the main window (not to the tray) ends the app, pop-outs included.
    for (const secondary of secondaryWindows) secondary.close()
  })

  guardNavigation(window)

  window.webContents.on('did-finish-load', () => {
    if (pendingDeepLink) dispatchDeepLink(pendingDeepLink)
  })

  loadRenderer(window)

  return window
}

/** Same isolation as the main window: the typed bridge, nothing else. */
function appWebPreferences(): WebPreferences {
  return {
    preload: join(__dirname, '../preload/index.js'),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
    spellcheck: true
  }
}

/** App windows never navigate away from the renderer or open child windows. */
function guardNavigation(window: BrowserWindow): void {
  const openLink = (url: string) => {
    if (!openSiteLink(url, window)) openExternalSafely(url)
  }
  window.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return
    event.preventDefault()
    openLink(url)
  })
}

function openSiteLink(url: string, owner?: BrowserWindow): boolean {
  const site = desktopSiteTarget(url, rendererDevUrl && new URL(rendererDevUrl).origin)
  if (!site) return false
  if (owner && !owner.isDestroyed()) owner.webContents.send(IpcChannel.deepLink, site.href)
  else {
    showMainWindow()
    dispatchDeepLink(site.href)
  }
  return true
}

/** Loads the renderer; `route` (pop-out windows) becomes `?route=` for the memory router. */
function loadRenderer(window: BrowserWindow, route?: string): void {
  if (rendererDevUrl) {
    const url = new URL(rendererDevUrl)
    if (route) url.searchParams.set('route', route)
    void window.loadURL(url.toString())
  } else {
    void window.loadFile(rendererIndex, route ? { query: { route } } : undefined)
  }
}

/**
 * A pop-out window (WIN-*, DESK-09): the same renderer in its compact shell,
 * starting at `route`. Realtime subscriptions are counted per web contents in
 * ipc.ts, so each pop-out holds and releases its own.
 */
function createSecondaryWindow(route: string): BrowserWindow {
  const colors = chromeColors()
  const anchor = BrowserWindow.getFocusedWindow() ?? mainWindow
  const bounds = anchor && !anchor.isDestroyed() ? anchor.getBounds() : undefined
  const width = 960
  const height = bounds ? Math.min(Math.max(bounds.height, 600), 900) : 820

  const window = new BrowserWindow({
    width,
    height,
    ...(bounds ? { x: bounds.x + 36, y: bounds.y + 36 } : {}),
    minWidth: 480,
    minHeight: 360,
    show: false,
    title: 'NodeLoc',
    icon: windowIcon,
    backgroundColor: colors.background,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : titleBarOverlay(colors),
    webPreferences: appWebPreferences()
  })
  if (process.platform !== 'darwin') window.setIcon(windowIcon)

  secondaryWindows.add(window)
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => secondaryWindows.delete(window))
  guardNavigation(window)
  loadRenderer(window, route)
  return window
}

/** Account and unread changes go to every app window; deep links stay with the main window. */
function sendToAppWindows(channel: string, ...args: unknown[]): void {
  for (const window of [mainWindow, ...secondaryWindows]) {
    if (window && !window.isDestroyed()) window.webContents.send(channel, ...args)
  }
}

function showMainWindow(): void {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

/**
 * Handles a `nodeloc://` link: the sign-in callback goes to the auth
 * service; anything else is delivered to the renderer once it has loaded.
 */
function dispatchDeepLink(url: string): void {
  if (isAuthCallback(url) && auth) {
    pendingDeepLink = undefined
    void auth.handleCallback(url).then((result) => {
      if (!result.ok) mainWindow?.webContents.send(IpcChannel.authError, result.reason)
    })
    return
  }
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send(IpcChannel.deepLink, url)
    pendingDeepLink = undefined
  } else {
    pendingDeepLink = url
  }
}

/**
 * Whether a frame URL is our renderer page, in any window. Compares origin
 * (dev server) or the index file path, so `?route=` pop-outs and hashes pass
 * while look-alike prefixes (another port, a sibling file) don't.
 */
function isAppUrl(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (rendererDevUrl) {
    const renderer = new URL(rendererDevUrl)
    return parsed.origin === renderer.origin && (parsed.pathname === renderer.pathname || parsed.pathname === '/index.html')
  }
  const index = pathToFileURL(rendererIndex)
  return parsed.protocol === 'file:' && decodeURIComponent(parsed.pathname).toLowerCase() === decodeURIComponent(index.pathname).toLowerCase()
}

function chromeColors(): WindowColors {
  const mode = nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  const palette = deriveDesktopPalette(mode, PALETTE_PRESETS[mode][0])
  return { background: palette['--bg'], header: palette['--header-bg'], symbol: palette['--header-text'] }
}

/** Grants only what the app uses; everything else (camera, geolocation, …) is denied. */
function restrictPermissions(): void {
  const allowed = new Set(['notifications', 'clipboard-sanitized-write', 'fullscreen'])
  for (const target of [session.defaultSession, session.fromPartition(SESSION_PARTITION)]) {
    target.setPermissionRequestHandler((_contents, permission, callback) => {
      callback(allowed.has(permission))
    })
  }
}
