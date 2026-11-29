export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** User actions take priority over screen loads and background refreshes. */
export type RequestPriority = 'user' | 'foreground' | 'background'

export type QueryPrimitive = string | number | boolean
export type QueryValue = QueryPrimitive | readonly QueryPrimitive[] | null | undefined

export interface ApiRequest {
  method?: HttpMethod
  /** Dispatch this account-specific request only while this user is signed in. */
  expectedUsername?: string
  /** Site-relative path such as `/api/v1/topics`. Absolute URLs are rejected. */
  path: string
  /** Array values repeat the query parameter. */
  query?: Record<string, QueryValue>
  json?: unknown
  /** Reuse for retries of the same lottery ticket purchase. */
  idempotencyKey?: string
  priority?: RequestPriority
  /** Defaults to 20 seconds. */
  timeoutMs?: number
}

export type ApiErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'invalidRequest'
  | 'unprocessable'
  | 'tooLarge'
  | 'rateLimited'
  | 'server'
  | 'challenged'
  | 'offline'
  | 'timeout'
  | 'decode'
  | 'unknown'

/**
 * A failed request, classified. Carries no user-facing text: the renderer
 * turns `kind` into a translated message, and shows `serverMessage` only for
 * validation errors, where plugins send friendly Chinese copy.
 */
export interface ApiError {
  kind: ApiErrorKind
  status?: number
  serverMessage?: string
  errorType?: string
  mergedInto?: { topicId: number; postNumber: number }
  retryAfterSeconds?: number
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; error: ApiError }

export type UploadType =
  | 'composer'
  | 'avatar'
  | 'card_background'
  | 'profile_background'
  | 'chat-composer'
  | 'category_logo'
  | 'category_logo_dark'
  | 'category_background'
  | 'category_background_dark'

export interface UploadRequest {
  expectedUsername?: string
  fileName: string
  mimeType: string
  data: ArrayBuffer
  uploadType: UploadType
}

/** Uploaded file as used by the desktop composer. */
export type UploadResult = UploadedFile | { videoSha1: string }

export interface UploadedFile {
  id: number
  url: string
  short_url: string
  short_path?: string
  original_filename: string
  filesize: number
  width?: number | null
  height?: number | null
  thumbnail_width?: number | null
  thumbnail_height?: number | null
  extension: string
  human_filesize?: string
}
