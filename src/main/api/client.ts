import { app } from 'electron'
import type { ApiRequest, ApiResult, UploadRequest, UploadResult } from '@shared/api'
import { classifyHttpError, classifyNetworkError } from './errors'
import { nativeSiteFetch, type NativeBody } from './native-fetch'
import type { RequestScheduler } from './scheduler'

export interface Credentials { token: string }

interface ClientOptions {
  origin: string
  scheduler: RequestScheduler
  getCredentials: () => Credentials | null
  getLanguage?: () => string
  onLoggedOut?: (token: string) => void
}

interface ApiUpload {
  id: number
  url: string
  filename: string
  size: number
  width?: number
  height?: number
}

const platformNames: Record<string, string> = { win32: 'Windows', linux: 'Linux', darwin: 'macOS' }

function isAppApiPath(path: string, method: string): boolean {
  return (method === 'GET' && /^\/apps\/[\w-]+\.json$/.test(path)) ||
    (method === 'PUT' && /^\/apps\/admin\/apps\/[1-9]\d*\/domains\.json$/.test(path))
}

export class NodeLocClient {
  constructor(private readonly options: ClientOptions) {}

  request<T>(request: ApiRequest): Promise<ApiResult<T>> {
    const method = request.method ?? (request.json === undefined ? 'GET' : 'POST')
    const url = this.buildUrl(request.path, method, request.query)
    const priority = request.priority ?? 'foreground'
    if (!url || !['GET', 'PUT', 'POST', 'PATCH', 'DELETE'].includes(method) ||
        !['user', 'foreground', 'background'].includes(priority) ||
        ('form' in request) || (method === 'GET' && request.json !== undefined)) {
      return Promise.resolve({ ok: false, error: { kind: 'invalidRequest' } })
    }
    const body = request.json === undefined ? undefined : JSON.stringify(request.json)
    const token = this.options.getCredentials()?.token
    return this.options.scheduler.schedule(priority, () =>
      this.perform<T>(url, method, token, body, body === undefined ? undefined : 'application/json', request.timeoutMs ?? 20_000, request.idempotencyKey))
  }

  async upload(request: UploadRequest): Promise<ApiResult<UploadResult>> {
    if (!(request.data instanceof ArrayBuffer)) return { ok: false, error: { kind: 'invalidRequest' } }
    const token = this.options.getCredentials()?.token
    const video = request.uploadType === 'composer' &&
      (request.mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|mkv)$/i.test(request.fileName))
    if (!video && request.data.byteLength > 15 * 1024 * 1024) return { ok: false, error: { kind: 'tooLarge' } }
    const form = new FormData()
    if (!video && !request.mimeType.startsWith('image/')) form.set('kind', 'attachment')
    form.set('file', new Blob([request.data], { type: request.mimeType }), request.fileName)
    const encoded = new Response(form)
    const url = new URL(video ? '/api/v1/videos' : '/api/v1/uploads', this.options.origin)
    const result = await this.options.scheduler.schedule('user', () =>
      this.perform<{ upload?: ApiUpload; video?: { sha1: string } }>(url, 'POST', token, encoded.body!,
        encoded.headers.get('content-type')!, video ? 30 * 60_000 : 180_000))
    if (!result.ok) return result
    if (video) {
      const sha1 = result.data?.video?.sha1
      return sha1 && /^[a-f0-9]{40}$/.test(sha1)
        ? { ok: true, status: result.status, data: { videoSha1: sha1 } }
        : { ok: false, error: { kind: 'decode', status: result.status } }
    }
    const file = result.data?.upload
    if (!file?.url || !file.id) return { ok: false, error: { kind: 'decode', status: result.status } }
    return { ok: true, status: result.status, data: {
      id: file.id, url: file.url, short_url: file.url, original_filename: file.filename ?? request.fileName,
      extension: (file.filename ?? request.fileName).split('.').pop() ?? '', filesize: file.size, width: file.width, height: file.height
    } }
  }

  async openNotificationStream(signal: AbortSignal): Promise<Response> {
    const token = this.options.getCredentials()?.token
    const response = await nativeSiteFetch(new URL('/api/v1/notifications/stream', this.options.origin), {
      headers: { ...this.headers(token), Accept: 'text/event-stream' }, signal
    })
    if (response.status === 401 && token) this.options.onLoggedOut?.(token)
    return response
  }

  private headers(token?: string): Record<string, string> {
    return {
      'User-Agent': `NodeLoc Desktop/${app.getVersion()} (${platformNames[process.platform] ?? process.platform})`,
      'Accept-Language': this.options.getLanguage?.() ?? 'zh-CN',
      'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  }

  private async perform<T>(url: URL, method: string, token?: string, body?: NativeBody,
    contentType?: string, timeoutMs = 20_000, idempotencyKey?: string): Promise<ApiResult<T>> {
    // A queued mutation must never run for the account that signed in after it was enqueued.
    if (token !== this.options.getCredentials()?.token) return { ok: false, error: { kind: 'unauthorized' } }
    try {
      const headers = this.headers(token)
      if (contentType) headers['Content-Type'] = contentType
      if (idempotencyKey && /^[A-Za-z0-9_-]{1,100}$/.test(idempotencyKey)) headers['Idempotency-Key'] = idempotencyKey
      const response = await nativeSiteFetch(url, { method, body, headers, signal: AbortSignal.timeout(timeoutMs) })
      const text = await response.text()
      if (token !== this.options.getCredentials()?.token) return { ok: false, error: { kind: 'unauthorized' } }
      if (!response.ok) {
        const error = classifyHttpError(response.status, response.headers, text)
        if (token && error.kind === 'unauthorized' && error.errorType === 'unauthorized') this.options.onLoggedOut?.(token)
        if (error.retryAfterSeconds && error.retryAfterSeconds <= 300) this.options.scheduler.backOff(error.retryAfterSeconds)
        return { ok: false, error }
      }
      try {
        return { ok: true, status: response.status, data: text.trim() ? JSON.parse(text) as T : null as T }
      } catch {
        return { ok: false, error: { kind: 'decode', status: response.status } }
      }
    } catch (error) {
      return { ok: false, error: classifyNetworkError(error) }
    }
  }

  private buildUrl(path: string, method: string, query?: ApiRequest['query']): URL | undefined {
    if (typeof path !== 'string' || !path.startsWith('/') || /[\\?#]/.test(path)) return
    let url: URL
    try {
      url = new URL(path, this.options.origin)
      if (url.origin !== this.options.origin || url.pathname !== path) return
      // Reject encoded separators and dot segments before classifying privileged paths.
      if (path.split('/').some(part => /[\\/%?#\x00-\x1f]/.test(decodeURIComponent(part)) || /^\.{1,2}$/.test(decodeURIComponent(part)))) return
      const decoded = decodeURIComponent(path)
      // A few documented app JSON endpoints are outside /api/v1.
      const publicAuth = path === '/api/v1/auth/providers' && method === 'GET' ||
        path === '/api/v1/auth/password-reset' && method === 'POST'
      if (!publicAuth && !(decoded.startsWith('/api/v1/') && !/^\/api\/v1\/auth(?:\/|$)/i.test(decoded)) &&
          !isAppApiPath(decoded, method)) return
    } catch { return }
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value == null) continue
      for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(name, String(item))
    }
    return url
  }
}
