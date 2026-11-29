import type { RequestPriority } from '@shared/api'

const priorities: RequestPriority[] = ['user', 'foreground', 'background']

/** Run interactive requests first, respecting concurrency and the server's Retry-After. */
export class RequestScheduler {
  private readonly queues: Record<RequestPriority, Array<() => void>> = { user: [], foreground: [], background: [] }
  private active = 0
  private pausedUntil = 0
  private timer?: NodeJS.Timeout

  constructor(private readonly maxConcurrent: number) {}

  schedule<T>(priority: RequestPriority, task: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queues[priority].push(() => {
        this.active++
        task().then(resolve, reject).finally(() => {
          this.active--
          this.drain()
        })
      })
      this.drain()
    })
  }

  backOff(seconds: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, Date.now() + seconds * 1000)
    this.drain()
  }

  private drain(): void {
    clearTimeout(this.timer)
    const delay = this.pausedUntil - Date.now()
    if (delay > 0) {
      this.timer = setTimeout(() => this.drain(), delay)
      return
    }
    for (const priority of priorities) {
      const queue = this.queues[priority]
      while (this.active < this.maxConcurrent && queue.length) queue.shift()!()
    }
  }
}
