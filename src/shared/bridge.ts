import type { DesktopSignInProvider } from './site'
import type { SiteViews } from './site-views'
import type { ApiRequest, ApiResult, UploadRequest, UploadResult } from './api'

export interface WindowColors {
  background: string
  header: string
  symbol: string
}

export type ThemeSource = 'system' | 'light' | 'dark'
export type AppLanguage = 'zh-CN' | 'en'
export type LanguagePreference = 'system' | AppLanguage

export interface AppInfo {
  version: string
  isPackaged: boolean
  themeSource: ThemeSource
}

export type UpdateStatus = 'idle' | 'checking' | 'upToDate' | 'downloading' | 'ready' | 'manual' | 'installing' | 'error' | 'unavailable'

export interface UpdateState {
  status: UpdateStatus
  version?: string
  progress?: number
  error?: 'network' | 'invalidRelease' | 'download' | 'verification' | 'installer'
}

/** A community game/applet opened in its isolated desktop runtime window. */
export interface DesktopAppLaunchRequest {
  name?: string
  /** The topic/post where the app is installed, used for blocks apps and as a fallback. */
  homeUrl?: string
  /** Present when launching an embed directly from cooked post HTML. */
  installId?: number
  surface?: 'blocks' | 'webview'
}

export interface EmbeddedAppBounds {
  x: number
  y: number
  width: number
  height: number
  visible: boolean
  fullscreen?: boolean
}

export interface EmbeddedAppMountRequest extends EmbeddedAppBounds {
  viewId: string
  installId: number
  homeUrl?: string
}

export interface SiteMountRequest extends EmbeddedAppBounds {
  viewId: string
  url: string
  expectedUsername?: string
}

export interface AdminMountRequest extends SiteMountRequest {
  expectedUsername: string
}

/** The main process broadcasts session state without exposing the token. */
export type AuthStatus = 'signedOut' | 'pending' | 'signedIn' | 'expired'

export interface AuthState {
  status: AuthStatus
  username?: string
}

export type AuthCompletion =
  | { ok: true; state: AuthState }
  | { ok: false; reason: 'noPending' | 'invalidCallback' | 'rejected' | 'network' }

export type AuthFailureReason = Extract<AuthCompletion, { ok: false }>['reason']

/** An event delivered to a window that subscribed to its channel. */
export interface RealtimeMessage {
  channel: string
  messageId: number
  data: unknown
}

/** Unread totals from the signed-in account’s notification stream. */
export interface NotificationCounts {
  unread: number
  unreadHighPriority: number
  allUnread: number
  newPersonalMessages: number
}

export type NotificationCategory = 'replies' | 'likes' | 'messages' | 'chat' | 'nodes' | 'rewards' | 'system'

export const NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = ['replies', 'likes', 'messages', 'chat', 'nodes', 'rewards', 'system']

/** Window and startup behaviour (device-local). */
export interface AppPreferences {
  closeToTray: boolean
  launchAtLogin: boolean
  language: LanguagePreference
}

/** Desktop notification preferences (device-local). */
export interface NotificationSettings {
  unreadBadge: boolean
  enabled: boolean
  sound: boolean
  categories: Record<NotificationCategory, boolean>
}

/** Everything the renderer may ask of the main process. Exposed as `window.nodeloc`. */
export interface NodelocBridge {
  api: {
    request<T = unknown>(request: ApiRequest): Promise<ApiResult<T>>
    upload(request: UploadRequest): Promise<ApiResult<UploadResult>>
  }
  auth: {
    getState(): Promise<AuthState>
    /** Opens the site's authorization page in the system browser. */
    start(provider?: DesktopSignInProvider): Promise<AuthState>
    reopenBrowser(): Promise<void>
    cancel(): Promise<AuthState>
    /** Finishes sign-in from a pasted `nodeloc://auth?code=...` link. */
    completeWithUrl(url: string): Promise<AuthCompletion>
    /** Ends this device’s session and forgets its token. */
    signOut(): Promise<AuthState>
  }
  realtime: {
    /** Starts receiving live events for this channel in the current window. */
    subscribe(channel: string, lastId?: number): Promise<void>
    unsubscribe(channel: string): Promise<void>
  }
  notifications: {
    getCounts(): Promise<NotificationCounts | null>
    getSettings(): Promise<NotificationSettings>
    updateSettings(patch: Partial<NotificationSettings>): Promise<NotificationSettings>
  }
  siteViews: SiteViews
  cache: {
    clear(): Promise<void>
    /** Reads a disk snapshot (JSON text) saved with `write`, or null. Keys: [a-z0-9._-]. */
    read(key: string): Promise<string | null>
    write(key: string, value: string): Promise<boolean>
  }
  app: {
    getInfo(): Promise<AppInfo>
    getPreferences(): Promise<AppPreferences>
    updatePreferences(patch: Partial<AppPreferences>): Promise<AppPreferences>
  }
  updates: {
    getState(): Promise<UpdateState>
    /** Checks now and starts the background download on supported installations. */
    check(): Promise<UpdateState>
    install(): Promise<UpdateState>
    openDownload(): Promise<void>
  }
  theme: {
    setSource(source: ThemeSource): Promise<void>
    setWindowColors(colors: WindowColors): Promise<void>
  }
  shell: {
    /** Site links stay in the desktop shell; external http(s) and mailto links use the system. */
    openExternal(url: string): Promise<boolean>
    /** Downloads an http(s) file through the save dialog. */
    saveFile(url: string): Promise<boolean>
    copyText(text: string): Promise<void>
  }
  browser: {
    mountSiteView(request: SiteMountRequest): Promise<boolean>
    mountAdmin(request: AdminMountRequest): Promise<boolean>
    /** Opens the website version of a site page in the calling window. */
    open(url: string): Promise<boolean>
  }
  apps: {
    /** Runs a community game/applet inside an isolated NodeLoc desktop window. */
    open(request: DesktopAppLaunchRequest): Promise<boolean>
    /** Mounts an isolated app surface over a post's inline placeholder. */
    mount(request: EmbeddedAppMountRequest): Promise<boolean>
    update(viewId: string, bounds: EmbeddedAppBounds): Promise<boolean>
    unmount(viewId: string): Promise<void>
  }
  windows: {
    /**
     * Opens an in-app route (`/t/123`, a path starting with `/`) in a separate,
     * compact app window. Returns false when the route is rejected.
     */
    open(route: string): Promise<boolean>
  }
  events: {
    onOpenSitePage(listener: (path: string) => void): () => void
    onSiteLocation(listener: (viewId: string, path: string) => void): () => void
    onAdminLocation(listener: (viewId: string, route: string) => void): () => void
    /** `nodeloc://` links and notification clicks (forum URLs) to route inside the app. */
    onDeepLink(listener: (url: string) => void): () => void
    onAuthChanged(listener: (state: AuthState) => void): () => void
    /** A browser callback arrived but couldn't complete sign-in. */
    onAuthError(listener: (reason: AuthFailureReason) => void): () => void
    onRealtime(listener: (message: RealtimeMessage) => void): () => void
    onPreferencesChanged(listener:(prefs:AppPreferences)=>void):()=>void
    onNotificationCounts(listener: (counts: NotificationCounts | null) => void): () => void
    onUpdateState(listener: (state: UpdateState) => void): () => void
  }
}

export const IpcChannel = {
  apiRequest: 'api:request',
  apiUpload: 'api:upload',
  authGetState: 'auth:get-state',
  authStart: 'auth:start',
  authReopen: 'auth:reopen',
  authCancel: 'auth:cancel',
  authComplete: 'auth:complete',
  authSignOut: 'auth:sign-out',
  realtimeSubscribe: 'realtime:subscribe',
  realtimeUnsubscribe: 'realtime:unsubscribe',
  notificationsCounts: 'notifications:counts',
  notificationsGetSettings: 'notifications:get-settings',
  notificationsUpdateSettings: 'notifications:update-settings',
  sitePostOrigin: 'site:post-origin',
  siteReferenceCard: 'site:reference-card',
  siteTags: 'site:tags',
  siteTag: 'site:tag',
  siteProfile: 'site:profile',
  cacheClear: 'cache:clear',
  cacheRead: 'cache:read',
  cacheWrite: 'cache:write',
  appInfo: 'app:info',
  appGetPreferences: 'app:get-preferences',
  appUpdatePreferences: 'app:update-preferences',
  updateGetState: 'update:get-state',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateOpenDownload: 'update:open-download',
  themeSetSource: 'theme:set-source',
  themeSetWindowColors: 'theme:set-window-colors',
  openExternal: 'shell:open-external',
  saveFile: 'shell:save-file',
  copyText: 'shell:copy-text',
  browserOpen: 'browser:open',
  openSitePage: 'event:open-site-page',
  siteMount: 'site:mount',
  siteLocation: 'site:location',
  adminMount: 'admin:mount',
  adminLocation: 'admin:location',
  appsOpen: 'apps:open',
  appsMount: 'apps:mount',
  appsUpdate: 'apps:update',
  appsUnmount: 'apps:unmount',
  windowOpen: 'window:open',
  deepLink: 'event:deep-link',
  authChanged: 'event:auth-changed',
  authError: 'event:auth-error',
  realtimeMessage: 'event:realtime',
  preferencesChanged:'event:preferences-changed',
  notificationCounts: 'event:notification-counts',
  updateState: 'event:update-state'
} as const
