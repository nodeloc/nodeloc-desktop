import { RemovalNotice } from './RemovalNotice'
import { useQuery } from '@tanstack/react-query'
import { AnswerAction } from './AnswerAction'
import { TradeCard } from './TradeCard'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { TopicDetailNavigationState } from '../../lib/topic-detail-navigation'
import { RepostSource } from '../social/RepostSource'
import type { Post, TopicView } from '../../api/types'
import { Spinner } from '../../components/Spinner'
import { paths } from '../../lib/routes'
import { useCategoryIndex } from '../../api/site'
import { Gift, Pin, LockKeyhole, Trophy } from 'lucide-react'
import { useAuthState } from '../account/use-session'
import { useProfile } from '../profile/use-profile'
import { FollowButton } from '../profile/ProfileHeader'
import { PostContent } from '../content/PostContent'
import { useLocalPost } from '../interactions/post-overrides'
import { DeletedNotice } from './DeletedNotice'
import { LotteryCard } from './LotteryCard'
import { PostActions } from './PostActions'
import { PostAuthor } from './PostAuthor'
import { RedEnvelopeBanner } from './RedEnvelopeBanner'
import styles from './TopicHeader.module.css'

interface TopicHeaderProps {
  topic: TopicView
  op: Post
  /** Shown between the opening post and the replies (focused-thread notice). */
  controls?: ReactNode
  notice?: ReactNode
  /** The replies are being reloaded (new sort order). */
  repliesLoading?: boolean
}

/** The opening post, its actions and the start of the reply thread. */
export function TopicHeader({
  topic,
  op,
  controls,
  notice,
  repliesLoading = false
}: TopicHeaderProps): React.JSX.Element {
  const { t } = useTranslation()
  const local = useLocalPost(op)
  const node = useCategoryIndex()?.byId.get(topic.category_id)
  const auth = useAuthState()
  const navState = useLocation().state as TopicDetailNavigationState | null
  const known = navState?.repost
  const summary = known?.topicId === topic.id && known.viewer === auth.username ? known.source : undefined
  const origin = useQuery({
    queryKey: ['topic-origin', topic.id, auth.username],
    enabled: !local.deleted && !!window.nodeloc.siteViews?.postOrigin && (!navState?.backgroundLocation || !!known),
    queryFn: () => window.nodeloc.siteViews.postOrigin(topic.id, auth.username ?? null),
    retry: false,
    staleTime: 60_000
  })
  const repost = origin.isSuccess ? origin.data : summary
  const replyCount = Math.max(topic.posts_count - 1, 0)

  return (
    <div className={styles.header}>
      <div className={styles.authorLine}>
        <PostAuthor
          post={op}
          size="op"
          meta={
            <>
              <span>· {t('reader.views', { count: topic.views })}</span>
              {node && <Link to={paths.node(node.slug)}>· n/{node.slug}</Link>}
            </>
          }
        />
        {auth.status === 'signedIn' && auth.username !== op.username && !local.deleted && (
          <AuthorFollow username={op.username} />
        )}
      </div>

      <h1 className={styles.title}>
        {!local.deleted && op.lottery && (
          <span className={styles.lotteryBadge}><Gift aria-hidden="true" />{t('reader.lottery.title')}</span>
        )}
        {topic.pinned && <Pin aria-label={t('reader.pinned')} />}
        {topic.closed && <LockKeyhole aria-label={t('reader.closed')} />}
        {topic.is_featured && <Trophy aria-label={t('reader.featured')} />}
        {topic.title}
      </h1>
      {topic.details.removal && (
        <RemovalNotice key={op.id} data={topic.details.removal} topicId={topic.id} postId={op.id} node={node?.slug} />
      )}
      {local.deleted && <DeletedNotice post={op} variant="topic" />}
      {!local.deleted && topic.red_envelope && (
        <RedEnvelopeBanner
          envelope={topic.red_envelope}
          owner={op.username}
          title={topic.title}
          canReply={!!topic.details.can_create_post}
        />
      )}
      <div className={styles.body} data-post-number={1}>
        {!local.deleted && <PostContent html={local.cooked} post={op} size="body" />}
      </div>
      {!local.deleted && repost && <RepostSource source={repost} />}
      {!local.deleted && topic.has_trade && <TradeCard key={op.id} postId={op.id} topicId={topic.id} />}
      {!local.deleted && op.lottery && <LotteryCard lottery={op.lottery} />}
      <div className={styles.actionRow}>
        <PostActions post={op} topic={topic} />
        {topic.tags && topic.tags.length > 0 && (
          <nav className={styles.tags}>
            {topic.tags.map((tag) => {
              const name = typeof tag === 'string' ? tag : tag.name
              const slug = typeof tag === 'string' ? tag : tag.slug
              return (
                <Link key={name} to={paths.tag(slug)} className={styles.tag}>
                  #{name}
                </Link>
              )
            })}
          </nav>
        )}
      </div>

      {topic.details.accepted_answer && (
        <section className={styles.answer}>
          <strong>{t('deskAccount.bestAnswer')}</strong>
          <Link to={paths.topic(topic.id, topic.details.accepted_answer.post_number)}>
            #{topic.details.accepted_answer.post_number} · u/{topic.details.accepted_answer.username}
          </Link>
          <small>
            {t(
              topic.details.accepted_answer.accepted_by === 'moderator'
                ? 'deskAccount.acceptedByMod'
                : 'deskAccount.acceptedByAuthor'
            )}
            {topic.details.accepted_answer.reputation_awarded > 0 &&
              ' · ' + t('deskAccount.answerReputation', { points: topic.details.accepted_answer.reputation_awarded })}
          </small>
          {topic.details.can_accept && (
            <AnswerAction topicId={topic.id} postId={topic.details.accepted_answer.post_id} accepted />
          )}
        </section>
      )}
      {notice}

      <div className={styles.repliesBar}>
        <h2>{replyCount > 0 ? t('reader.replies', { count: replyCount }) : t('reader.noReplies')}</h2>
        {controls}
        {repliesLoading && <Spinner size={16} />}
      </div>
    </div>
  )
}

function AuthorFollow({ username }: { username: string }): React.JSX.Element | null {
  const { data } = useProfile(username)
  return data ? <FollowButton user={data.user} /> : null
}
