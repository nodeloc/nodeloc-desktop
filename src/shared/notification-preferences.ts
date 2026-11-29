import type { NotificationCategory } from './bridge'

export interface QuietHours {
  quiet: boolean
  quiet_from: string
  quiet_to: string
  tz?: string
}

export function quietHoursActive(settings: QuietHours | undefined, now = new Date()): boolean {
  if (!settings?.quiet) return false
  const from = settings.quiet_from,
    to = settings.quiet_to
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || from === to) return false
  try {
    const time = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: settings.tz || 'Asia/Shanghai'
    }).format(now)
    return from < to ? time >= from && time < to : time >= from || time < to
  } catch {
    return false
  }
}

export const desktopCategories: Record<string, readonly NotificationCategory[]> = {
  replies: ['replies'],
  messages: ['messages', 'chat'],
  activity: ['likes'],
  nodes: ['nodes'],
  rewards: ['rewards'],
  security: ['system']
}

const kinds: Record<string, NotificationCategory> = {
  reply: 'replies',
  reply_comment: 'replies',
  mention: 'replies',
  message: 'messages',
  vote: 'likes',
  bookmark: 'likes',
  repost: 'likes',
  follow: 'likes',
  watching: 'nodes',
  followed_topic: 'nodes',
  node_topic: 'nodes',
  node_hot_topic: 'nodes',
  node_announce: 'nodes',
  mod: 'nodes',
  trade: 'rewards',
  energy: 'rewards',
  level: 'rewards',
  points: 'rewards',
  raffle: 'rewards',
  safe: 'system'
}
export function desktopNotificationCategory(kind: string): NotificationCategory {
  return kinds[kind] ?? 'system'
}
