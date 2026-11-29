import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiException, apiRequest } from '../../api/client'
import { siteQuery } from '../../api/site'
import { topicItem, type ApiTopic } from '../../api/v1-topics'
import type { NestedSort } from '../../api/types'
import { useAuthState } from '../account/use-session'
import { memberNodeQuery } from '../social/member-nodes'
import { getNumber, readPost, readTopic, readView, threadRoots, topicExtras, type ThreadPage } from './v1-topic'

function wireSort(sort: NestedSort | null) {
  return sort === 'hot' ? 'controversial' : sort === 'top' || sort === null ? 'best' : sort
}

function useReadHeader(topicId: number) {
  const queryClient = useQueryClient()
  const { username } = useAuthState()
  return () => queryClient.fetchQuery({
    queryKey: ['topic', topicId, 'header'], staleTime: 60_000,
    queryFn: async () => {
      const [detail, site] = await Promise.all([readTopic(topicId, 0, 1), queryClient.ensureQueryData(siteQuery)])
      if (username) void queryClient.invalidateQueries({ queryKey: memberNodeQuery(username).queryKey })
      const categoryId = site.categories.find((n) => n.slug === detail.topic.node_slug)?.id ?? 0
      const topic = readView(detail, categoryId)
      const raw = detail.posts.find((post) => post.post_number === 1)
      if (!raw) throw new ApiException({ kind: 'notFound', status: 404 })
      const op_post = readPost(topicId, raw, username)
      topic.details.can_edit = op_post.can_edit
      topic.user_id = op_post.user_id
      await topicExtras(topic, op_post, detail)
      return { topic, op_post }
    }
  })
}

export function useRelatedTopics(topicId: number, enabled: boolean) {
  return useQuery({
    queryKey: ['topic', topicId, 'related'], enabled, staleTime: 60_000,
    queryFn: async () => (await apiRequest<{ topics: ApiTopic[] }>({
      path: '/api/v1/topics/' + topicId + '/related', query: { kind: 'similar' }, priority: 'background'
    })).topics.map((topic) => topicItem(topic))
  })
}

export function useNestedTopic(topicId: number, sort: NestedSort | null) {
  const header = useReadHeader(topicId)
  const { username } = useAuthState()
  return useInfiniteQuery({
    queryKey: ['topic', topicId, 'nested', sort ?? 'default'], initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const [first, page] = await Promise.all([
        pageParam === 0 ? header() : undefined,
        apiRequest<ThreadPage>({ path: '/api/v1/topics/' + topicId + '/thread', query: { sort: wireSort(sort), offset: pageParam }, priority: 'user' })
      ])
      return { ...first, roots: threadRoots(topicId, page, username), next: page.next_offset }
    },
    getNextPageParam: (page) => page.next,
    placeholderData: (previous, query) => query?.queryKey[1] === topicId ? previous : undefined,
    staleTime: 60_000
  })
}

export function useTopicContext(topicId: number, number: number) {
  const header = useReadHeader(topicId)
  const { username } = useAuthState()
  return useQuery({
    queryKey: ['topic', topicId, 'context', number], staleTime: 60_000, retry: false,
    queryFn: async () => {
      const [first, target_post] = await Promise.all([header(), getNumber(topicId, number, username)])
      const ancestors = []
      let parent = target_post.reply_to_post_number
      let child = number
      while (parent != null && parent > 1 && parent < child && ancestors.length < 12) {
        const ancestor = await getNumber(topicId, parent, username)
        ancestors.unshift(ancestor)
        child = parent
        parent = ancestor.reply_to_post_number
      }
      return { ...first, target_post, ancestor_chain: ancestors }
    }
  })
}

export async function fetchChildren(topicId: number, number: number, after: number, username?: string) {
  const page = await apiRequest<ThreadPage>({
    path: '/api/v1/topics/' + topicId + '/thread', query: { parent: number, after }, priority: 'user'
  })
  return { children: threadRoots(topicId, page, username).find((post) => post.post_number === number)?.children ?? [], next: page.next_after ?? null }
}
