import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { showToast } from '../../components/toast-store'
import { useAuthState } from '../account/use-session'
import { useWriteErrorMessage } from '../social/use-write-error'
import { userPath } from './use-profile'
import { referenceCardKey } from '../content/reference-card-key'
import type { ProfileResponse, ProfileUser } from './types'

interface FollowContext {
  previous?: ProfileResponse
  mine?: ProfileResponse
}

/**
 * Follow or unfollow. The profile's follower count, and the
 * signed-in user's own following count if cached, move at once and roll back
 * on failure.
 */
export function useFollowUser(username: string) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const writeError = useWriteErrorMessage()
  const me = useAuthState().username

  return useMutation<unknown, unknown, boolean, FollowContext>({
    mutationFn: (follow) =>
      apiRequest<unknown>({
        expectedUsername: me, method: follow ? 'PUT' : 'DELETE',
        path: userPath(username) + '/follow',
        priority: 'user'
      }),
    onMutate: async (follow) => {
      const key = ['profile', username]
      await queryClient.cancelQueries({ queryKey: key, exact: true })
      const previous = queryClient.getQueryData<ProfileResponse>(key)
      if (!previous || previous.user.viewer_following === follow) return { previous }

      const delta = follow ? 1 : -1
      const user: ProfileUser = {
        ...previous.user,
        viewer_following: follow,
        follower_count: Math.max(0, previous.user.follower_count + delta)
      }
      queryClient.setQueryData<ProfileResponse>(key, { ...previous, user })

      const mine = me ? queryClient.getQueryData<ProfileResponse>(['profile', me]) : undefined
      if (me && mine) {
        queryClient.setQueryData<ProfileResponse>(['profile', me], {
          ...mine,
          user: { ...mine.user, following_count: Math.max(0, mine.user.following_count + delta) }
        })
      }
      return { previous, mine }
    },
    onError: (error, _follow, context) => {
      if (context?.previous) queryClient.setQueryData(['profile', username], context.previous)
      if (me && context?.mine) queryClient.setQueryData(['profile', me], context.mine)
      showToast(writeError(error), 'danger')
    },
    onSuccess: (_response, follow) => {
      void queryClient.invalidateQueries({ queryKey: referenceCardKey(me, 'user') })
      void queryClient.invalidateQueries({ queryKey: ['followed-people', me] })
      showToast(t(follow ? 'profile.followed' : 'profile.unfollowed', { username }), 'success', async () => {
        try {
          await apiRequest({ expectedUsername: me, path: userPath(username) + '/follow', method: follow ? 'DELETE' : 'PUT', priority: 'user' })
          await Promise.all([['profile', username], ['profile', me], ['followed-people', me], referenceCardKey(me, 'user')].map(queryKey =>
            queryClient.invalidateQueries({ queryKey })))
          showToast(t(follow ? 'profile.unfollowed' : 'profile.followed', { username }), 'success')
        } catch (error) { showToast(writeError(error), 'danger') }
      })
    }
  })
}
