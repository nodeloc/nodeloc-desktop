import type { BasicUser, TopicListItem, RepostSummary, TopicSpecial, VoteDirection } from './types'
import type { CategoryIndex } from './site'

export interface ApiTopic {
  repost?: RepostSummary | null
  special?: TopicSpecial | null
  viewer_saved?: boolean
  id: number
  title: string
  node_slug: string
  node_name?: string
  author: string
  author_id?: number
  author_avatar?: string | null
  tags?: string[]
  excerpt?: string | null
  reply_count?: number
  vote_score?: number
  views?: number
  created_at: string
  last_posted_at?: string
  first_post_id?: number
  viewer_vote?: number
  last_read_post_number?: number | null
  highest_post_number?: number
  unread_count?: number
  closed?: boolean
  pinned?: boolean
  featured?: boolean
  image_url?: string | null
  card_media?: { images?: { url: string; original_url: string }[]; video?: { url: string | null } | null } | null
}

export function voteDirection(value: number | undefined): VoteDirection {
  return value === 1 ? 'up' : value === -1 ? 'down' : 'none'
}

export function topicAuthor(topic: ApiTopic): BasicUser | undefined {
  return topic.author_id == null ? undefined : { id: topic.author_id, username: topic.author, avatar_template: topic.author_avatar ?? '' }
}

export function topicItem(topic: ApiTopic, index?: CategoryIndex): TopicListItem {
  return {
    node: topic.node_slug ? { slug: topic.node_slug, name: topic.node_name || topic.node_slug } : undefined,
    repost: topic.repost, special: topic.special, viewerSaved: topic.viewer_saved,
    id: topic.id, slug: String(topic.id), title: topic.title, category_id: index?.bySlug.get(topic.node_slug)?.id,
    created_at: topic.created_at, last_posted_at: topic.last_posted_at, excerpt: topic.excerpt,
    posts_count: (topic.reply_count ?? 0) + 1, reply_count: topic.reply_count ?? 0, views: topic.views ?? 0,
    like_count: topic.vote_score ?? 0, op_vote_score: topic.vote_score, op_post_id: topic.first_post_id,
    op_vote_direction: voteDirection(topic.viewer_vote), op_can_vote_up: true, op_can_vote_down: true,
    posters: topic.author_id == null ? [] : [{ user_id: topic.author_id, extras: 'latest' }],
    pinned: topic.pinned, closed: topic.closed, is_featured: topic.featured, tags: topic.tags,
    image_url: topic.image_url, topic_images: topic.card_media?.images?.map((image) => image.original_url || image.url),
    topic_thumbnails: topic.card_media?.images?.map((image) => image.url), topic_video_url: topic.card_media?.video?.url,
    last_read_post_number: topic.last_read_post_number, highest_post_number: topic.highest_post_number,
    unseen: (topic.unread_count ?? 0) > 0
  }
}
