import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiException, apiRequest } from '../../api/client'
import type { VoteDirection } from '../../api/types'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { useRequireSignIn } from '../account/use-session'
import { usePostOverrides, type VoteSnapshot } from './post-overrides'

const weight = (direction: VoteDirection): number => (direction === 'up' ? 1 : direction === 'down' ? -1 : 0)
const counted = (direction: VoteDirection): number => (direction === 'none' ? 0 : 1)

/** The expected result of a vote, shown immediately; the server response replaces it. */
export function applyVote(current: VoteSnapshot, next: VoteDirection): VoteSnapshot {
  return {
    ...current,
    direction: next,
    score: current.score - weight(current.direction) + weight(next),
    count: Math.max(0, current.count - counted(current.direction) + counted(next))
  }
}

export function useVote(fromFeed = false): (postId: number, current: VoteSnapshot, direction: VoteDirection) => Promise<void> {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const requireSignIn = useRequireSignIn()
  const patch = usePostOverrides((state) => state.patch)

  return useCallback(
    async (postId, current, direction) => {
      if (!requireSignIn()) return
      patch(postId, { vote: applyVote(current, direction) })
      try {
        const post = await apiRequest<{ upvotes: number; downvotes: number; viewer_vote: number }>({
          method: 'PUT',
          path: `/api/v1/posts/${postId}/vote`,
          json: { value: weight(direction), from: fromFeed ? 'feed' : undefined },
          priority: 'user'
        })
        patch(postId, { vote: { ...current, score: post.upvotes - post.downvotes, count: post.upvotes + post.downvotes, direction: post.viewer_vote > 0 ? 'up' : post.viewer_vote < 0 ? 'down' : 'none' } })
      } catch (error) {
        patch(postId, { vote: current })
        const limited = error instanceof ApiException && error.error.kind === 'rateLimited' && direction === 'down'
        showToast(limited ? t('interactions.vote.downvoteLimit') : errorMessage(error), 'danger')
      }
    },
    [fromFeed, requireSignIn, patch, errorMessage, t]
  )
}
