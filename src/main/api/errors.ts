import type { ApiError } from '@shared/api'

/** Node reports transport failures before an HTTP response is available. */
export function classifyNetworkError(error: unknown): ApiError {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code && ['ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH'].includes(code)) return { kind: 'offline' }
    if (code === 'ETIMEDOUT') return { kind: 'timeout' }
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return { kind: 'timeout' }
  }
  return { kind: 'unknown' }
}

export function classifyHttpError(status: number, headers: Headers, bodyText: string): ApiError {
  const body = parseObject(bodyText)
  const detail = body?.error && typeof body.error === 'object' ? body.error as JsonObject : undefined
  const base: ApiError = {
    kind: 'unknown',
    status,
    serverMessage: typeof detail?.message === 'string' ? detail.message : undefined,
    errorType: typeof detail?.code === 'string' ? detail.code : undefined
  }

  // `server: cloudflare` is on every response, so it proves nothing. A real
  // challenge carries `cf-mitigated`, or is a 403 with an HTML page where
  // the forum API would have sent JSON.
  const isHtml = (headers.get('content-type') ?? '').includes('text/html')
  if (headers.has('cf-mitigated') || (status === 403 && isHtml)) return { ...base, kind: 'challenged' }

  if (status === 401) return { ...base, kind: 'unauthorized' }

  switch (status) {
    case 400:
      return { ...base, kind: 'invalidRequest' }
    case 403:
      return { ...base, kind: 'forbidden' }
    case 404: {
      const target = detail?.merged_into
      if (base.errorType === 'merged' && target && typeof target === 'object') {
        const { topic_id, post_number } = target as JsonObject
        if (typeof topic_id === 'number' && Number.isSafeInteger(topic_id) && topic_id > 0 &&
          typeof post_number === 'number' && Number.isSafeInteger(post_number) && post_number > 0) {
          return { ...base, kind: 'notFound', mergedInto: { topicId: topic_id, postNumber: post_number } }
        }
      }
      return { ...base, kind: 'notFound' }
    }
    case 409:
      return { ...base, kind: 'conflict' }
    case 413:
      return { ...base, kind: 'tooLarge' }
    case 422:
      return { ...base, kind: 'unprocessable' }
    case 429:
      return { ...base, kind: 'rateLimited', retryAfterSeconds: retryAfter(headers) }
  }
  return { ...base, kind: status >= 500 ? 'server' : 'unknown' }
}

type JsonObject = Record<string, unknown>

function parseObject(text: string): JsonObject | undefined {
  try {
    const value: unknown = JSON.parse(text)
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as JsonObject)
      : undefined
  } catch {
    return undefined
  }
}


function retryAfter(headers: Headers): number | undefined {
  const seconds = Number(headers.get('retry-after'))
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}
