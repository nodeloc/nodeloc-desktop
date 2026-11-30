import { Notification, nativeImage, type BrowserWindow, type Tray } from 'electron'
import type { ApiResult } from '@shared/api'
import type { NotificationCategory, NotificationCounts } from '@shared/bridge'
import type { ForumNotification, NotificationsResponse } from '@shared/notification'
import { nativeReviewRoute } from '@shared/review-route'
import { EventEmitter } from 'node:events'
import type { NodeLocClient } from '../api/client'
import type { SettingsStore } from '../settings'
import { strings } from '../strings'
import { quietHoursActive, desktopNotificationCategory, type QuietHours } from '@shared/notification-preferences'
import { unreadBadge } from './badge'
import type { NotificationStream } from './message-bus'

export interface NotificationServiceOptions {
  client: NodeLocClient
  bus: NotificationStream
  settings: SettingsStore
  origin: string
  appIcon: string
  trayIcon: string
  getWindow: () => BrowserWindow | null
  getTray: () => Tray | null
  openUrl: (url: string) => void
}

export class NotificationService extends EventEmitter<{ counts: [NotificationCounts | null] }> {
  private counts: NotificationCounts | null = null
  private username?: string
  private active = false
  private generation = 0
  private latestAlert = 0
  private quiet?: QuietHours
  private lastChecked = 0
  private deliveryVersion = 0
  private lastBadge = -1
  private unreadRevision = 0

  constructor(private readonly options: NotificationServiceOptions) {
    super()
    options.bus.on('message', ({ channel, data }) => {
      if (!this.active) return
      if (channel === '/chat') {
        const event = data as {
          type?: string
          kind?: string
          conversation?: number
          sender_name?: string
          muted?: boolean
          mentioned?: boolean
          system?: boolean
        }
        if (
          event.type === 'new' &&
          event.kind !== 'direct' &&
          !event.system &&
          event.sender_name &&
          event.sender_name.toLowerCase() !== this.username?.toLowerCase() &&
          (!event.muted || event.mentioned) &&
          event.conversation
        ) {
          void this.alert(
            'chat',
            event.mentioned
              ? strings.notification.chatMention(event.sender_name)
              : strings.notification.chatMessage(event.sender_name),
            '',
            this.options.origin + '/chat/g/' + event.conversation
          )
        }
        return
      }
      if (channel !== '/unread') return
      const value = (data as { unread?: number }).unread
      if (typeof value !== 'number') return
      const old = this.counts
      this.apply({ unread: value, allUnread: value, unreadHighPriority: 0, newPersonalMessages: 0 })
      const revision = ++this.unreadRevision
      if (value > 0) void this.readPriorityCounts(revision, value, !!old && value > old.unread)
    })
  }

  getCounts(): NotificationCounts | null {
    return this.counts
  }

  /** v1 streams the total; the unread notification pages carry the individual kinds. */
  private async readPriorityCounts(revision: number, total: number, showNewest: boolean): Promise<void> {
    let before: number | undefined
    let mentions = 0
    let direct = 0
    do {
      const result: ApiResult<NotificationsResponse> = await this.options.client.request<NotificationsResponse>({
        path: '/api/v1/notifications', query: { filter: 'unread', limit: 50, before }, priority: 'background',
        expectedUsername: this.username
      })
      if (revision !== this.unreadRevision || !this.active || !result.ok) return
      const page = result.data
      if (showNewest && before === undefined) this.showNew(page.notifications[0])
      for (const item of page.notifications) {
        if (item.read) continue
        if (item.kind === 'mention') mentions++
        else if (item.kind === 'message') direct++
      }
      const next = page.next_before
      if (!next || (before !== undefined && next >= before)) break
      before = next
    } while (mentions + direct < 100)
    this.apply({ unread: total, allUnread: total, unreadHighPriority: mentions + direct, newPersonalMessages: direct })
  }

  start(username?: string): void {
    if (this.active && this.username === username) return
    if (this.active) this.stop()
    this.username = username
    this.active = true
    this.options.bus.subscribe('/chat')
    this.options.bus.subscribe('/unread')
    this.options.bus.start()
  }

  stop(): void {
    if (this.active) {
      this.options.bus.unsubscribe('/chat')
      this.options.bus.unsubscribe('/unread')
    }
    this.options.bus.stop()
    this.active = false
    this.unreadRevision++
    this.generation++
    this.latestAlert = 0
    this.quiet = undefined
    this.lastChecked = 0
    this.deliveryVersion++
    this.apply(null)
  }

  private showNew(item: ForumNotification | undefined): void {
    const { notifications } = this.options.settings.get()
    const win = this.options.getWindow()
    if (!notifications.enabled || !Notification.isSupported() || (win?.isVisible() && win.isFocused())) return
    if (!item || item.id <= this.latestAlert) return
    this.latestAlert = item.id
    void this.alert(
      desktopNotificationCategory(item.data?.pref || item.kind),
      item.data?.title || strings.notification.generic(item.actor ?? ''),
      item.data?.body || item.topic_title || '',
      this.destination(item),
      item.data?.pref === 'safe'
    )
  }

  updateAccountDelivery(username: string, payload: unknown): void {
    if (
      !this.active ||
      this.username !== username ||
      !payload ||
      typeof payload !== 'object' ||
      !('delivery' in payload)
    )
      return
    const value = payload.delivery as Partial<QuietHours> | null
    if (
      !value ||
      typeof value.quiet !== 'boolean' ||
      typeof value.quiet_from !== 'string' ||
      typeof value.quiet_to !== 'string'
    )
      return
    this.quiet = {
      quiet: value.quiet,
      quiet_from: value.quiet_from,
      quiet_to: value.quiet_to,
      tz: typeof value.tz === 'string' ? value.tz : undefined
    }
    this.lastChecked = Date.now()
    this.deliveryVersion++
  }

  private async readQuietHours(): Promise<void> {
    if (Date.now() - this.lastChecked < 60_000 || !this.username) return
    const username = this.username
    const version = this.deliveryVersion
    const result = await this.options.client.request({ path: '/api/v1/me/settings', priority: 'background' })
    if (result.ok && version === this.deliveryVersion) this.updateAccountDelivery(username, result.data)
  }

  private async alert(
    category: NotificationCategory,
    title: string,
    body: string,
    target: string,
    security = false
  ): Promise<void> {
    const { notifications } = this.options.settings.get()
    const win = this.options.getWindow()
    if (
      !notifications.enabled ||
      (category !== 'system' && !notifications.categories[category]) ||
      !Notification.isSupported() ||
      (win?.isVisible() && win.isFocused())
    )
      return
    const generation = this.generation
    if (!security) {
      await this.readQuietHours()
      if (
        generation !== this.generation ||
        quietHoursActive(this.quiet) ||
        (win?.isVisible() && win.isFocused()) ||
        !this.options.settings.get().notifications.enabled ||
        (category !== 'system' && !this.options.settings.get().notifications.categories[category])
      )
        return
    }
    const alert = new Notification({
      title,
      body: body.slice(0, 280),
      icon: this.options.appIcon,
      silent: !notifications.sound
    })
    alert.on('click', () => {
      if (generation === this.generation) this.options.openUrl(target)
    })
    alert.show()
    win?.flashFrame(true)
  }

  private destination(item: ForumNotification): string {
    const review = item.data?.path && nativeReviewRoute(item.data.path)
    if (review) return new URL(review, this.options.origin).href
    if (item.topic_id)
      return this.options.origin + '/t/-/' + item.topic_id + (item.post_number ? '/' + item.post_number : '')
    if (item.kind === 'follow' && item.actor) return this.options.origin + '/u/' + encodeURIComponent(item.actor)
    if (item.kind === 'message' && item.actor) return this.options.origin + '/chat/u/' + encodeURIComponent(item.actor)
    const path = item.data?.path
    if (path?.startsWith('/')) {
      try {
        const url = new URL(path, this.options.origin)
        if (url.origin === this.options.origin) return url.href
      } catch {
        /* A malformed path still opens the inbox. */
      }
    }
    return this.options.origin + '/notifications'
  }

  private apply(counts: NotificationCounts | null): void {
    this.counts = counts
    this.refreshBadges()
    this.emit('counts', counts)
  }

  refreshBadges(): void {
    const total = this.options.settings.get().notifications.unreadBadge ? (this.counts?.allUnread ?? 0) : 0
    const window = this.options.getWindow()
    if (process.platform === 'win32' && window && !window.isDestroyed())
      window.setOverlayIcon(total > 0 ? unreadBadge(total) : null, total > 0 ? strings.unreadOverlay(total) : '')
    const tray = this.options.getTray()
    tray?.setToolTip(total > 0 ? strings.trayUnread(total) : strings.appName)
    if (tray && this.lastBadge !== total) {
      tray.setImage(total > 0 ? unreadBadge(total) : nativeImage.createFromPath(this.options.trayIcon))
      this.lastBadge = total
    }
  }
}
