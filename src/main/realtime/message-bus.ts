import { EventEmitter } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import type { NodeLocClient } from '../api/client'

export interface BusMessage {
  message_id: number
  channel: string
  data: unknown
}

/** Parses complete SSE events, including split UTF-8 characters and multi-line data. */
export async function readEvents(body: ReadableStream<Uint8Array>, emit: (event: string, data: unknown) => void): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = ''
  let fields: string[] = []
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, '')
        buffer = buffer.slice(newline + 1)
        if (!line) {
          if (fields.length && (event === 'chat' || event === 'unread' || event === 'review')) {
            let data: unknown
            try { data = JSON.parse(fields.join('\n')) } catch { data = undefined }
            if (data && typeof data === 'object') emit(event, data)
          }
          event = ''
          fields = []
        } else if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) fields.push(line.slice(5).replace(/^ /, ''))
      }
    }
  } finally {
    reader.releaseLock()
  }
}

/** One authenticated event stream for the account. Window subscriptions fan out locally. */
export class NotificationStream extends EventEmitter<{ message: [BusMessage] }> {
  private readonly refs = new Map<string, number>()
  private controller?: AbortController
  private sequence = 0

  constructor(private readonly client: NodeLocClient) { super() }

  subscribe(channel: string, _lastId = -1): void {
    this.refs.set(channel, (this.refs.get(channel) ?? 0) + 1)
  }

  unsubscribe(channel: string): void {
    const count = (this.refs.get(channel) ?? 0) - 1
    if (count > 0) this.refs.set(channel, count)
    else this.refs.delete(channel)
  }

  start(): void {
    if (this.controller) return
    this.controller = new AbortController()
    void this.listen(this.controller.signal)
  }

  stop(): void {
    this.controller?.abort()
    this.controller = undefined
  }

  reconnect(): void {
    if (!this.controller) return
    this.stop()
    this.start()
  }

  private publish(channel: string, data: unknown): void {
    if (this.refs.has(channel)) this.emit('message', { channel, data, message_id: ++this.sequence })
  }

  private async listen(signal: AbortSignal): Promise<void> {
    let backoff = 1000
    while (!signal.aborted) {
      try {
        const response = await this.client.openNotificationStream(signal)
        if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
          await response.body?.cancel()
          throw new Error('Event stream unavailable')
        }
        this.publish('/chat', { type: 'resync' })
        await readEvents(response.body, (event, data) => {
          if (signal.aborted) return
          backoff = 1000
          this.publish('/' + event, data)
        })
      } catch {
        // Network interruptions and sleep are recoverable.
      }
      if (signal.aborted) return
      await wait(backoff, undefined, { signal }).catch(() => undefined)
      backoff = Math.min(30000, backoff * 2)
    }
  }
}
