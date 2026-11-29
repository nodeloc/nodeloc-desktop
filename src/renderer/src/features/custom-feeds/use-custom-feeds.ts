import type { ApiRequest } from '@shared/api'
import type { SiteResponse } from '../../api/types'
import { SITE_QUERY_KEY } from '../../api/site'
import { nodeSummary, nodeCategory, type ApiNode } from '../../api/v1-nodes'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { showToast } from '../../components/toast-store'
import { useIsSignedIn } from '../account/use-session'
import type { CustomFeedsResponse } from '../social/types'
import { CUSTOM_FEEDS_KEY } from '../social/use-personal-nav'
import { useWriteErrorMessage } from '../social/use-write-error'
import type { CustomFeedDetail, CustomFeedInput } from './types'

const enc = encodeURIComponent

interface Feed {
  id: number
  name: string
  color: string
  public: boolean
  description: string
  owner: string
  mine: boolean
  nodes: Array<{ slug: string; name: string; color: string; member_count: number }>
}

async function fetchFeed(client: QueryClient, request: ApiRequest): Promise<CustomFeedDetail> {
  const site = client.getQueryData<SiteResponse>(SITE_QUERY_KEY)
  const { feed } = await apiRequest<{ feed: Feed }>(request)
  const categories = new Map(site?.categories.map(node => [node.slug, node]))
  return {
    ...feed,
    slug: String(feed.id),
    private: !feed.public,
    show_on_profile: feed.public,
    username: feed.owner,
    can_edit: feed.mine,
    node_count: feed.nodes.length,
    nodes: feed.nodes.map(node => ({
      ...node,
      uploaded_logo: categories.get(node.slug)?.uploaded_logo,
      uploaded_logo_dark: categories.get(node.slug)?.uploaded_logo_dark
    }))
  }
}

export const customFeedDetailKey = (slug: string) => ['custom-feed-detail', slug] as const

/** The native feed ID is also the desktop route slug. */
export function useCustomFeedDetail(_username: string, slug: string) {
  const client = useQueryClient()
  return useQuery({
    queryKey: customFeedDetailKey(slug),
    queryFn: () => fetchFeed(client, { path: `/api/v1/custom-feeds/${enc(slug)}` }),
    enabled: /^[1-9]\d*$/.test(slug),
    staleTime: 60_000
  })
}

/** Search the node directory for entries that can belong to a feed. */
export function useFeedNodeSearch(term: string) {
  const signedIn = useIsSignedIn()
  return useQuery({
    queryKey: ['custom-feeds', 'node-search', term],
    queryFn: async () =>
      (await apiRequest<{ nodes: ApiNode[] }>({ path: '/api/v1/nodes', query: { q: term, limit: 20 }, priority: 'user' })).nodes.filter(node => node.parent_id != null).map(node => nodeSummary(nodeCategory(node))),
    enabled: signedIn && term.length > 0,
    staleTime: 60_000
  })
}

/** Keeps the sidebar list, the detail and the feed's topic list in step with a changed feed. */
function applyFeed(queryClient: QueryClient, feed: CustomFeedDetail, { topicsChanged = false } = {}): void {
  queryClient.setQueryData<CustomFeedsResponse>(CUSTOM_FEEDS_KEY, (previous) => {
    if (!previous) return previous
    const rest = previous.custom_feeds.filter((item) => item.id !== feed.id)
    return { custom_feeds: [...rest, feed].sort((a, b) => a.name.localeCompare(b.name)) }
  })
  queryClient.setQueryData(customFeedDetailKey(feed.slug), (previous: CustomFeedDetail | undefined) =>
    // Update and create answers carry the nodes too; keep them if one ever doesn't.
    feed.nodes || !previous ? feed : { ...previous, ...feed }
  )
  if (topicsChanged) void queryClient.invalidateQueries({ queryKey: ['topic-list', 'custom-feed', feed.slug] })
}

export type SaveFeedVariables =
  | { mode: 'create'; input: CustomFeedInput }
  | { mode: 'edit'; feed: CustomFeedDetail; input: CustomFeedInput }
  | { mode: 'copy'; source: CustomFeedDetail; input: CustomFeedInput }

export function useSaveCustomFeed() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const writeError = useWriteErrorMessage()

  return useMutation<CustomFeedDetail, unknown, SaveFeedVariables>({
    mutationFn: async (variables) => {
      if (variables.mode === 'copy') return fetchFeed(queryClient, { method: 'POST', path: `/api/v1/custom-feeds/${variables.source.id}/copy`, priority: 'user' })
      const { input } = variables
      return fetchFeed(queryClient, { method: variables.mode === 'edit' ? 'PUT' : 'POST',
        path: variables.mode === 'edit' ? `/api/v1/custom-feeds/${variables.feed.id}` : '/api/v1/custom-feeds',
        json: { name: input.name.trim(), description: input.description.trim(), public: !input.private }, priority: 'user' })
    },
    onSuccess: (feed, variables) => {
      applyFeed(queryClient, feed)
      showToast(t(variables.mode === 'edit' ? 'customFeeds.saved' : 'customFeeds.created', { name: feed.name }), 'success')
    },
    onError: (error) => showToast(writeError(error), 'danger')
  })
}

/** `DELETE /custom-feeds/{id}` (204). */
export function useDeleteCustomFeed() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const writeError = useWriteErrorMessage()

  return useMutation<unknown, unknown, CustomFeedDetail>({
    mutationFn: (feed) => apiRequest({ method: 'DELETE', path: `/api/v1/custom-feeds/${feed.id}`, priority: 'user' }),
    onSuccess: (_response, feed) => {
      queryClient.setQueryData<CustomFeedsResponse>(CUSTOM_FEEDS_KEY, (previous) =>
        previous ? { custom_feeds: previous.custom_feeds.filter((item) => item.id !== feed.id) } : previous
      )
      queryClient.removeQueries({ queryKey: customFeedDetailKey(feed.slug) })
      showToast(t('customFeeds.deleted', { name: feed.name }), 'success')
    },
    onError: (error) => showToast(writeError(error), 'danger')
  })
}

interface FeedNodeVariables {
  feed: CustomFeedDetail
  nodeSlug: string
  add: boolean
}

export function useToggleFeedNode() {
  const queryClient = useQueryClient()
  const writeError = useWriteErrorMessage()

  return useMutation<CustomFeedDetail, unknown, FeedNodeVariables>({
    mutationFn: ({ feed, nodeSlug, add }) =>
      fetchFeed(queryClient, { method: add ? 'PUT' : 'DELETE',
        path: `/api/v1/custom-feeds/${feed.id}/nodes/${enc(nodeSlug)}`, priority: 'user' }),
    onSuccess: (feed) => applyFeed(queryClient, feed, { topicsChanged: true }),
    onError: (error) => showToast(writeError(error), 'danger')
  })
}
