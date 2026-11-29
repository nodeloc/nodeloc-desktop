import type { AuthState } from '@shared/bridge'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { apiRequest } from '../../api/client'
import type { CurrentUser } from '../../api/types'
import { usePostOverrides } from '../interactions/post-overrides'
import { useSignInDialog } from './sign-in-store'

export const AUTH_STATE_KEY = ['auth-state'] as const
export const CURRENT_USER_KEY = ['current-user'] as const

/** Queries that don't depend on who is signed in and survive an account change. */
const ACCOUNT_INDEPENDENT = new Set(['auth-state', 'app-info', 'about'])

const SIGNED_OUT: AuthState = { status: 'signedOut' }

export function useAuthStateQuery() {
  return useQuery({
    queryKey: AUTH_STATE_KEY,
    queryFn: () => window.nodeloc.auth.getState(),
    staleTime: Infinity
  })
}

export function useAuthState(): AuthState {
  return useAuthStateQuery().data ?? SIGNED_OUT
}

export function useIsSignedIn(): boolean {
  return useAuthState().status === 'signedIn'
}

/**
 * Mounted once: mirrors auth changes from the main process into the query
 * cache, and refetches everything user-specific (votes, bookmarks, read
 * state, private categories) when the signed-in account changes.
 */
export function useAuthSync(): void {
  const queryClient = useQueryClient()
  const account = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    const apply = (state: AuthState): void => {
      queryClient.setQueryData(AUTH_STATE_KEY, state)
      const current = state.status === 'signedIn' ? (state.username ?? '') : null
      if (account.current !== undefined && account.current !== current && state.status !== 'pending') {
        usePostOverrides.getState().reset()
        void queryClient.resetQueries({ predicate: (query) => !ACCOUNT_INDEPENDENT.has(String(query.queryKey[0])) })
      }
      if (state.status !== 'pending') account.current = current
    }
    void window.nodeloc.auth.getState().then(apply)
    return window.nodeloc.events.onAuthChanged(apply)
  }, [queryClient])
}

export function useAccountPermissions() {
  const auth = useAuthState()
  return useQuery({
    queryKey: ['account-permissions', auth.username],
    queryFn: () => apiRequest<{ permissions: string[]; limits: Record<string, number> }>({
      path: '/api/v1/me/permissions', expectedUsername: auth.username
    }),
    enabled: auth.status === 'signedIn',
    staleTime: 60_000
  })
}

export function useCurrentUser(): CurrentUser | undefined {
  const auth = useAuthState()
  const enabled = auth.status === 'signedIn'
  const user = useQuery({
    queryKey: [...CURRENT_USER_KEY, auth.username],
    queryFn: async () => {
      const { user } = await apiRequest<{ user: {
        id: number; username: string; name: string | null; title: string | null
        avatar_url: string | null; role: string; trust_level: number
      } }>({ path: '/api/v1/me' })
      return {
        id: user.id, username: user.username, name: user.name, title: user.title,
        trust_level: user.trust_level, avatar_template: user.avatar_url ?? '',
        admin: user.role === 'admin', moderator: user.role === 'moderator',
        staff: user.role === 'admin' || user.role === 'moderator'
      }
    },
    enabled,
    staleTime: 60_000
  }).data
  const points = useQuery({
    queryKey: ['points-balance', auth.username],
    queryFn: () => apiRequest<{ balance: number }>({ path: '/api/v1/points' }),
    enabled,
    staleTime: 60_000
  }).data
  const access = useAccountPermissions().data
  return useMemo(() => {
    if (!enabled || !user) return undefined
    return {
      ...user,
      gamification_score: points?.balance,
      can_enter_admin: access?.permissions.some(grant => grant.startsWith('admin.')),
      can_review: access?.permissions.includes('admin.review'),
      can_manage_chat_channels: access?.permissions.includes('chat.channels'),
      can_moderate_chat: access?.permissions.includes('chat.moderate'),
      can_create_trade: access?.permissions.includes('trades.create'),
      can_create_lottery: access?.permissions.includes('lotteries.create'),
      can_see_hidden: access?.permissions.includes('content.see_hidden'),
      can_vote_down: access?.permissions.includes('votes.down'),
      can_feature_topics: access?.permissions.includes('topics.curate'),
      can_create_community: access?.permissions.includes('nodes.create'),
      can_send_private_messages: access?.permissions.includes('messages.send'),
      can_create_topic: access && access.limits['topics.per_day'] !== 0
    }
  }, [user, points, access, enabled])
}

/**
 * For write actions: returns true when signed in; otherwise opens the
 * sign-in dialog and returns false.
 */
export function useRequireSignIn(): () => boolean {
  const signedIn = useIsSignedIn()
  const show = useSignInDialog((state) => state.show)
  return useCallback(() => {
    if (signedIn) return true
    show()
    return false
  }, [signedIn, show])
}
