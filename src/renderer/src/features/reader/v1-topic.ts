import { ApiException, apiRequest, isApiErrorKind } from '../../api/client'
import type { ApiTopic } from '../../api/v1-topics'
import { voteDirection } from '../../api/v1-topics'
import type { Post, TopicView, Lottery, RedEnvelope, BestAnswer, TopicRemoval } from '../../api/types'

export interface ApiPost {
  id: number; post_number: number; author: string; author_id: number; author_avatar?: string | null
  author_title?: string | null; created_at: string; edited_at?: string | null
  html: string; kind: string; version: number; upvotes: number; downvotes: number
  viewer_vote: number; viewer_bookmarked: boolean; reply_to_post_number?: number | null
  reply_count: number; replies?: number; deleted: boolean; deleted_at?: string | null
  deleted_by?: string; hidden: boolean; author_blocked?: boolean; collapsed?: boolean; can_edit?: boolean; can_delete?: boolean
}
export interface TopicDetail {
  topic: ApiTopic & { has_trade?: boolean; has_lottery?: boolean; has_red_envelope?: boolean; removal?: TopicRemoval; can_accept?: boolean; accepted_answer?: BestAnswer | null }
  posts: ApiPost[]; next_after: number | null; permissions: { reply: boolean; moderate: boolean }
}
export interface ThreadPage { posts: ApiPost[]; next_offset?: number; next_after?: number; accepted_answer?: { post_id: number } | null }

export function readTopic(id: number, after = 0, limit = 20) {
  return apiRequest<TopicDetail>({ path: '/api/v1/topics/' + id, query: { after, limit }, priority: 'user' })
}

export function readPost(topicId: number, post: ApiPost, username?: string): Post {
  const deleted = Boolean(post.deleted)
  const canVote = !deleted && post.kind === 'post' && post.author !== username
  return {
    id: post.id, topic_id: topicId, post_number: post.post_number, username: post.author, user_id: post.author_id,
    avatar_template: post.author_avatar ?? '', user_title: post.author_title, yours: username === post.author,
    cooked: post.html ?? '', created_at: post.created_at, updated_at: post.edited_at ?? post.created_at, version: post.version,
    post_type: post.kind === 'action' ? 3 : post.kind === 'whisper' ? 4 : 1,
    reply_to_post_number: post.reply_to_post_number ?? null, reply_count: post.reply_count,
    direct_reply_count: post.replies ?? post.reply_count, actions_summary: [],
    vote_score: post.upvotes - post.downvotes, vote_count: post.upvotes + post.downvotes,
    vote_direction: voteDirection(post.viewer_vote), can_vote_up: canVote, can_vote_down: canVote,
    can_edit: Boolean(post.can_edit), can_delete: Boolean(post.can_delete), can_view_edit_history: post.version > 1,
    bookmarked: post.viewer_bookmarked, deleted_at: post.deleted_at ?? null, user_deleted: post.deleted_by === 'author',
    deleted_post_placeholder: deleted, collapsed: post.collapsed || post.author_blocked, hidden: post.hidden,
    moderator: false, admin: false, staff: false, trust_level: 0, wiki: false,
    post_url: '/t/' + topicId + '?post=' + post.post_number
  }
}

export function threadRoots(topicId: number, page: ThreadPage, username?: string): Post[] {
  const roots: Post[] = []
  const posts = page.posts.map((raw) => readPost(topicId, raw, username))
  const byNumber = new Map(posts.map((post) => [post.post_number, post]))
  for (const post of posts) {
    post.accepted_answer = page.accepted_answer?.post_id === post.id
    const parent = byNumber.get(post.reply_to_post_number ?? 0)
    if (parent && parent.post_number < post.post_number) (parent.children ??= []).push(post)
    else roots.push(post)
  }
  return roots
}

export function readView(detail: TopicDetail, categoryId: number): TopicView {
  const t = detail.topic
  return { id: t.id, slug: String(t.id), title: t.title, tags: t.tags, category_id: categoryId, node_slug: t.node_slug,
    closed: Boolean(t.closed), pinned: Boolean(t.pinned), is_featured: t.featured, created_at: t.created_at,
    posts_count: (t.reply_count ?? 0) + 1, reply_count: t.reply_count ?? 0, like_count: t.vote_score ?? 0,
    views: t.views ?? 0, highest_post_number: t.highest_post_number, archived: false, visible: true,
    has_trade: detail.topic.has_trade, has_lottery: detail.topic.has_lottery, archetype: 'regular', details: { removal: detail.topic.removal, can_accept: detail.topic.can_accept, accepted_answer: detail.topic.accepted_answer, can_create_post: detail.permissions.reply, can_flag_topic: true } }
}

export async function getNumber(topicId: number, number: number, username?: string): Promise<Post> {
  const detail = await readTopic(topicId, number - 1, 1)
  const post = detail.posts.find((p) => p.post_number === number)
  if (!post) throw new ApiException({ kind: 'notFound', status: 404 })
  const result = readPost(topicId, post, username)
  result.accepted_answer = detail.topic.accepted_answer?.post_id === post.id
  return result
}

interface ApiHolder { username: string; avatar_url?: string | null; tickets: number; joined_at?: string }
interface ApiLottery {
  id: number; title: string; status: Lottery['status']; draw_at: string; drawn_at?: string | null; min_tickets: number; max_tickets: number
  min_participants: number; max_participants: number; min_trust_level: number; participant_count: number; ticket_count: number
  my_tickets: number; prizes: { name: string; prize: string; quantity: number; winners: ApiHolder[] }[]; participants: ApiHolder[]
}

export async function readLottery(post: Post): Promise<Lottery | null> {
  try {
    const { lottery: l } = await apiRequest<{ lottery: ApiLottery }>({ path: '/api/v1/posts/' + post.id + '/lottery', priority: 'background' })
    if (!l) return null
    return { ...l, user_id: post.user_id, owner:post.username, topic_id:post.topic_id, post_id: post.id,
        min_tickets_per_user: l.min_tickets, max_tickets_per_user: l.max_tickets, levels: l.prizes.map((p, i) => ({ id: i, ...p })),
        tickets_count: l.ticket_count, participants_count: l.participant_count, user_tickets: l.my_tickets, is_participating: l.my_tickets > 0,
        can_draw: null, can_manage: null, can_close: false,
        participants: l.participants.map((p) => ({ ...p, avatar_template: p.avatar_url ?? '', is_random: false })),
        winners: l.prizes.flatMap((p, index) => p.winners.map((w) => ({
          ...w, level_id: index, level_name: p.name, prize: p.prize, avatar_template: w.avatar_url ?? ''
        }))) }
  } catch (error) {
    if (isApiErrorKind(error, 'notFound')) return null
    throw error
  }
}

export async function topicExtras(topic: TopicView, op: Post, detail: TopicDetail) {
  await Promise.all([
    detail.topic.has_lottery && readLottery(op).then(lottery => { op.lottery = lottery }),
    detail.topic.has_red_envelope && apiRequest<{ red_envelope: Pick<RedEnvelope, 'topic_id' | 'total_points' | 'total_count' | 'claimed_count' | 'remaining_points' | 'created_at'> & { ended: boolean; claims: Array<{ username: string; post_id: number; points: number; created_at: string }> } }>({
      path: '/api/v1/topics/' + topic.id + '/red-envelope'
    }).then(({ red_envelope: e }) => {
      if (!e) return
      topic.red_envelope = { ...e, id: topic.id, user_id: op.user_id, exhausted: e.ended, available_count: e.total_count - e.claimed_count,
        claim_percentage: e.total_count ? e.claimed_count / e.total_count * 100 : 0 }
    })
  ])
}
