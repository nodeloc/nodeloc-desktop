import { request as httpsRequest } from 'node:https'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export type NativeBody = string | Uint8Array | ReadableStream<Uint8Array>

interface NativeRequest {
  method?: string
  headers?: Record<string, string>
  body?: NativeBody
  signal?: AbortSignal
}

/** Native transport for the forum API. No browser cookies, fetch metadata or automatic redirects. */
export function nativeSiteFetch(url: URL, init: NativeRequest): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(url, {
      method: init.method ?? 'GET',
      headers: init.headers,
      signal: init.signal
    }, (incoming) => {
      const headers = new Headers()
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) value.forEach(item => headers.append(key, item))
        else if (value !== undefined) headers.set(key, value)
      }
      const status = incoming.statusCode ?? 502
      if ([204, 205, 304].includes(status)) {
        incoming.resume()
        resolve(new Response(null, { status, headers }))
      } else {
        resolve(new Response(Readable.toWeb(incoming) as ReadableStream<Uint8Array>, { status, headers }))
      }
    })
    req.on('error', reject)
    if (init.body instanceof ReadableStream) {
      void pipeline(Readable.fromWeb(init.body), req).catch(reject)
    } else {
      req.end(init.body)
    }
  })
}
