import type { TFunction } from 'i18next'
import { SITE_ORIGIN } from '@shared/site'
import { nativeReviewRoute } from '@shared/review-route'
import { paths, siteUrlToRoute } from '../../lib/routes'
import type { NotificationItem } from './types'

const textKeys: Record<string, string> = {
  mention: 'mentioned',
  reply: 'replied',
  vote: 'liked',
  watching: 'posted',
  followed_topic: 'following_created_topic',
  node_topic: 'watching_category_or_tag',
  node_hot_topic: 'hotNodeTopic',
  repost: 'repost',
  follow: 'following',
  message: 'private_message'
}

export function notificationText(item: NotificationItem, t: TFunction): string {
  const translated = item.data?.title || (!item.topic_title ? item.data?.body : undefined)
  return (
    translated ||
    t('inbox.types.' + (textKeys[item.kind] ?? 'fallback'), {
      user: item.actor ?? '',
      title: item.topic_title ?? item.kind
    })
  )
}

export function notificationTarget(item: NotificationItem): { route?: string; url?: string } {
  const review = item.data?.path && nativeReviewRoute(item.data.path)
  if (review) return { route: review }
  if (item.topic_id) return { route: paths.topic(item.topic_id, item.post_number ?? undefined) }
  if (item.kind === 'follow' && item.actor) return { route: paths.user(item.actor) }
  if (item.kind === 'message' && item.actor) return { route: '/chat/@' + encodeURIComponent(item.actor) }
  if (item.data?.path?.startsWith('/')) {
    try {
      const url = new URL(item.data.path, SITE_ORIGIN)
      if (url.origin === SITE_ORIGIN) {
        const route = siteUrlToRoute(url)
        return route ? { route } : { url: url.href }
      }
    } catch {
      /* Unavailable destination. */
    }
  }
  return {}
}
