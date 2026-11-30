import { app, session, shell } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { AuthCompletion, AuthState } from '@shared/bridge'
import { APP_PROTOCOL, DESKTOP_SIGN_IN_PROVIDERS } from '@shared/site'
import type { Credentials, NodeLocClient } from '../api/client'
import { nativeSiteFetch } from '../api/native-fetch'
import type { CredentialStore, StoredCredentials } from './credential-store'

export const AUTH_REDIRECT = `${APP_PROTOCOL}://auth`
const PENDING_TTL_MS = 10 * 60_000

interface PendingAuthorization {
  verifier: string
  url: string
  createdAt: number
  exchange?: Promise<AuthCompletion>
}

export function isAuthCallback(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl)
    return url.protocol === `${APP_PROTOCOL}:` && url.host === 'auth' && !url.username && !url.password &&
      (url.pathname === '' || url.pathname === '/') && !url.hash
  } catch {
    return false
  }
}

export class AuthService extends EventEmitter<{ changed: [AuthState] }> {
  private pending: PendingAuthorization | null = null
  private credentials: StoredCredentials | null
  private expired = false
  private webSession: Promise<void> = Promise.resolve()

  constructor(
    private readonly store: CredentialStore,
    private readonly origin: string,
    private readonly partition: string,
    private readonly client: () => NodeLocClient,
    private readonly openLogin: (url: string) => void = url => { void shell.openExternal(url).catch(() => undefined) }
  ) {
    super()
    this.credentials = store.load()
  }

  getCredentials(): Credentials | null {
    return this.credentials && !this.expired ? { token: this.credentials.token } : null
  }

  state(): AuthState {
    if (this.pending && !this.pending.exchange && Date.now() - this.pending.createdAt > PENDING_TTL_MS) this.pending = null
    if (this.pending) return { status: 'pending', username: this.credentials?.username }
    if (!this.credentials) return { status: 'signedOut' }
    return { status: this.expired ? 'expired' : 'signedIn', username: this.credentials.username }
  }

  start(provider?: unknown): AuthState {
    const shortcut = DESKTOP_SIGN_IN_PROVIDERS.find(name => name === provider)
    if (provider !== undefined && !shortcut) throw new Error('Invalid sign-in provider')
    const path = shortcut ? '/auth/' + shortcut : '/login'
    const verifier = randomBytes(32).toString('base64url')
    const params = new URLSearchParams({
      app: 'desktop',
      redirect_uri: AUTH_REDIRECT,
      code_challenge: createHash('sha256').update(verifier).digest('base64url')
    })
    this.pending = { verifier, url: `${this.origin}${path}?${params}`, createdAt: Date.now() }
    this.reopenBrowser()
    return this.emitState()
  }

  reopenBrowser(): void {
    if (this.state().status === 'pending' && this.pending) this.openLogin(this.pending.url)
  }

  cancel(): AuthState {
    this.pending = null
    return this.emitState()
  }

  async handleCallback(rawUrl: string): Promise<AuthCompletion> {
    if (this.state().status !== 'pending' || !this.pending) return { ok: false, reason: 'noPending' }
    if (!isAuthCallback(rawUrl)) return { ok: false, reason: 'invalidCallback' }
    const query = new URL(rawUrl).searchParams
    if (query.get('error') === 'cancelled') return { ok: true, state: this.cancel() }
    const code = query.get('code')
    if (!code || query.getAll('code').length !== 1) return { ok: false, reason: 'invalidCallback' }

    const pending = this.pending
    pending.exchange ??= this.exchange(code, pending)
    return pending.exchange
  }

  private async exchange(code: string, pending: PendingAuthorization): Promise<AuthCompletion> {
    try {
      const response = await nativeSiteFetch(new URL('/api/v1/auth/app/exchange', this.origin), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': `NodeLocDesktop/${app.getVersion()}`
        },
        body: JSON.stringify({ code, code_verifier: pending.verifier, device: 'NodeLoc Desktop' }),
        signal: AbortSignal.timeout(20_000)
      })
      if (!response.ok) return { ok: false, reason: response.status >= 500 ? 'network' : 'rejected' }
      const data = await response.json() as { token?: string; user?: { username?: string } }
      if (typeof data.token !== 'string' || !data.token || typeof data.user?.username !== 'string' || !data.user.username) {
        return { ok: false, reason: 'rejected' }
      }
      if (this.pending !== pending) {
        void this.revoke(data.token)
        return { ok: false, reason: 'noPending' }
      }
      const credentials = { token: data.token, username: data.user.username }
      this.store.save(credentials)
      this.credentials = credentials
      this.expired = false
      this.pending = null
      void this.syncWebSession().catch(() => undefined)
      return { ok: true, state: this.emitState() }
    } catch {
      return { ok: false, reason: 'network' }
    } finally {
      // A code can be redeemed just once. A new login gets a fresh challenge.
      if (this.pending === pending) this.cancel()
    }
  }

  markExpired(token: string): void {
    if (!this.credentials || this.expired || this.credentials.token !== token) return
    this.expired = true
    this.store.clear()
    void this.syncWebSession().catch(() => undefined)
    this.emitState()
  }

  async verifyStoredSession(): Promise<void> {
    const credentials = this.credentials
    if (!credentials || this.expired) return
    const result = await this.client().request<{ user?: { username?: string } }>({ path: '/api/v1/me', priority: 'background' })
    if (this.credentials !== credentials || this.expired) return
    if (!result.ok) {
      if (result.error.kind === 'unauthorized') this.markExpired(credentials.token)
      return
    }
    const username = result.data?.user?.username
    if (username && username !== credentials.username) {
      this.credentials = { ...credentials, username }
      this.store.save(this.credentials)
      this.emitState()
    }
  }

  /** The backend uses the same token for its Bearer session and its HttpOnly web cookie. */
  syncWebSession(clearStorage = false): Promise<void> {
    this.webSession = this.webSession.catch(() => undefined).then(async () => {
      const web = session.fromPartition(this.partition)
      if (clearStorage) await web.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage'] })
      const cookie = { url: this.origin, name: 'nl_session' }
      const token = this.getCredentials()?.token
      if (token) {
        await web.cookies.set({ ...cookie, value: token, path: '/', secure: true, httpOnly: true, sameSite: 'lax' })
      } else {
        await web.cookies.remove(cookie.url, cookie.name)
      }
    })
    // Fail closed in the webview when the session cannot be set.
    return this.webSession
  }

  async signOut(): Promise<AuthState> {
    const token = this.getCredentials()?.token
    this.credentials = null
    this.expired = false
    this.pending = null
    this.store.clear()
    this.emitState()
    await Promise.all([this.syncWebSession(true), token ? this.revoke(token) : Promise.resolve()])
    return this.state()
  }

  private async revoke(token: string): Promise<void> {
    try {
      await nativeSiteFetch(new URL('/api/v1/auth/logout', this.origin), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'User-Agent': `NodeLocDesktop/${app.getVersion()}` },
        signal: AbortSignal.timeout(10_000)
      })
    } catch {
      // Locally signing out also works while offline.
    }
  }

  private emitState(): AuthState {
    const state = this.state()
    this.emit('changed', state)
    return state
  }
}
