import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'

export interface Badge {
  key: string
  name: string
  description: string
  how: string
  category: string
  category_key: string
  icon: string
  tier: number
  tier_name: string
  target: number
  current: number
  times: number
  reputation: number
  unlocked_at: string | null
  last_at: string | null
  holder_share: number
  unlocked: boolean
  pinned: boolean
  repeatable: boolean
  manual: boolean
  closed: boolean
  off: boolean
  legacy: boolean
}

export interface Overview {
  achievements: Badge[]
  unlocked_count: number
  total: number
  reputation: number
  showcase: string[]
  max_showcase: number
}

export interface TierStep {
  level: number
  name: string
  english: string
  threshold: number
}

export interface Reputation {
  reputation: number
  pending: number
  tier: number
  tier_name: string
  next?: TierStep
  needed: number
  progress: number
  week: number
  tiers: TierStep[]
  sources: { source: string; total: number }[]
  legend_review?: string
  tier_review?: string
  upgrade_locked_until?: string
  onboarding_done_at?: string
}

export interface ReputationRules {
  like_points: number
  like_pair_daily: number
  like_daily_cap: number
  accept_answerer: number
  accept_asker: number
  featured: number
  task_weekly_cap: number
  voter_min_days: number
  onboarding_wait_days: number
  thresholds: number[]
}

export interface TaskOverview {
  tasks: {
    key: string
    period: string
    title: string
    progress: number
    target: number
    done: boolean
    done_at?: string
    energy: number
    reputation: number
    cta?: string
    href?: string
    compose?: boolean
  }[]
  week_reputation: number
  week_cap: number
  reputation_eligible: boolean
}

export interface LedgerItem {
  id: number
  source: string
  amount: number
  status: string
  revoke: boolean
  title?: string
  url?: string
  memo?: string
  created_at: string
}

export interface Ledger {
  items: LedgerItem[]
  next?: string
}

export function useAchievements(username: string) {
  const client = useQueryClient()
  const baseKey = ['desk-account', username]
  const badgeKey = [...baseKey, 'achievements']
  const badges = useQuery({
    queryKey: badgeKey,
    queryFn: () => apiRequest<Overview>({ path: '/api/v1/achievements', expectedUsername: username })
  })
  // Reading the catalog can award newly earned badges and change both reputation and its ledger.
  const rep = useQuery({
    queryKey: [...baseKey, 'reputation'],
    queryFn: () => apiRequest<Reputation>({ path: '/api/v1/me/reputation', expectedUsername: username }),
    enabled: !badges.isFetching && !badges.isPending
  })
  const ledger = useInfiniteQuery({
    queryKey: [...baseKey, 'rep-ledger'],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      apiRequest<Ledger>({
        path: '/api/v1/me/reputation/ledger',
        expectedUsername: username,
        query: { before: pageParam || undefined, limit: pageParam ? 20 : 5 }
      }),
    getNextPageParam: (page) => page.next || undefined,
    enabled: !badges.isFetching && !badges.isPending
  })
  const tasks = useQuery({
    queryKey: [...baseKey, 'tasks'],
    queryFn: () => apiRequest<TaskOverview>({ path: '/api/v1/me/tasks', expectedUsername: username })
  })
  const rules = useQuery({
    queryKey: ['reputation-rules'],
    queryFn: async () => {
      const result = await apiRequest<{ reputation_rules?: ReputationRules }>({ path: '/api/v1/tiers' })
      return result.reputation_rules ?? null
    },
    staleTime: 5 * 60_000
  })
  const pin = useMutation({
    mutationFn: (badge: Badge) =>
      apiRequest({
        path: '/api/v1/achievements/' + encodeURIComponent(badge.key) + '/pin',
        method: badge.pinned ? 'DELETE' : 'PUT',
        expectedUsername: username
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: badgeKey }),
        client.invalidateQueries({ queryKey: ['profile', username] })
      ])
  })
  return { badges, rep, ledger, tasks, rules, pin }
}
