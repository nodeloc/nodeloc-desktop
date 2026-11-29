import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../api/client'
import { useCategoryIndex } from '../../api/site'
import type { BasicUser, Category, DirectoryApp, SearchPost } from '../../api/types'
import { topicItem, type ApiTopic } from '../../api/v1-topics'
import type { AppsDirectoryResponse, SearchResult } from './types'
import type { PostQuery } from './search-query'

interface ApiSearchNode { slug: string; name: string; color: string; description: string; member_count: number }
export type SearchNode = Pick<Category, 'slug' | 'name' | 'color' | 'description_text' | 'description_excerpt' |
  'uploaded_logo' | 'uploaded_logo_dark' | 'parent_category_id'> & { id?: number; topic_count?: number }

interface SearchPage {
  topics: ApiTopic[]
  posts: Array<{ id: number; topic_id: number; post_number: number; created_at: string; upvotes: number; author: string; blurb: string; excerpt: string }>
  nodes: ApiSearchNode[]
  users: Array<{ username: string; name: string; avatar?: string | null }>
  tags: Array<{ name: string; label: string; topic_count: number }>
  has_more: boolean
  next_page?: number
}

function searchPage(query: PostQuery, type: string, page = 1) {
  return apiRequest<SearchPage>({ path: '/api/v1/search', query: { q: query.q, node: query.node, sort: query.sort, type, page }, priority: 'user' })
}

export function useSearchPosts(query: PostQuery, scope: 'topics' | 'posts' = 'posts') {
  const index = useCategoryIndex()
  const search = useInfiniteQuery({
    queryKey: ['search', query.q, query.node, query.sort, scope], initialPageParam: 1,
    queryFn: ({ pageParam }) => searchPage(query, scope, pageParam),
    getNextPageParam: (page) => page.has_more ? page.next_page : undefined,
    staleTime: 60_000
  })
  const results = useMemo(() => {
    const seen = new Set<number>()
    const items: SearchResult[] = []
    for (const page of search.data?.pages ?? []) {
      const topics = new Map(page.topics.map((t) => [t.id, topicItem(t, index)]))
      for (const hit of page.posts) {
        const id = scope === 'topics' ? hit.topic_id : hit.id
        const date = scope === 'topics' ? (topics.get(hit.topic_id)?.created_at ?? hit.created_at) : hit.created_at
        if (seen.has(id) || (query.since !== undefined && Date.parse(date) < query.since)) continue
        seen.add(id)
        const post: SearchPost = { ...hit, username: hit.author, avatar_template: '', like_count: hit.upvotes }
        post.blurb = hit.excerpt ?? hit.blurb
        if (scope === 'topics') post.post_number = 1
        items.push({ post, topic: topics.get(hit.topic_id) })
      }
    }
    return items
  }, [index, scope, search.data, query.since])
  return { ...search, results }
}

function userResult(user: SearchPage['users'][number]): BasicUser {
  return { id: 0, username: user.username, name: user.name, avatar_template: user.avatar ?? '' }
}

export function useNodeResults(text: string, preview = false) {
  const index = useCategoryIndex()
  const query = useInfiniteQuery({
    queryKey: ['search-nodes', text, preview], initialPageParam: 1,
    queryFn: ({ pageParam }) => searchPage({ q: text }, preview ? 'all' : 'nodes', pageParam),
    getNextPageParam: (page, _pages, previous) => !preview && page.has_more ? previous + 1 : undefined,
    staleTime: 60_000
  })
  const nodes: SearchNode[] = (query.data?.pages ?? []).flatMap(page => page.nodes.map(node =>
    index?.bySlug.get(node.slug) ?? { slug: node.slug, name: node.name, color: node.color, description_text: node.description }
  ))
  return { ...query, nodes, tags: query.data?.pages[0]?.tags ?? [], users: (query.data?.pages[0]?.users ?? []).map(userResult) }
}

export function useTagResults(text: string) {
  return useInfiniteQuery({
    queryKey: ['search-tags', text], initialPageParam: 1,
    queryFn: ({ pageParam }) => searchPage({ q: text }, 'tags', pageParam),
    getNextPageParam: page => page.has_more ? page.next_page : undefined,
    staleTime: 60_000
  })
}

export function useUserSearch(term: string) {
  const query = useInfiniteQuery({
    queryKey: ['search-users', term], initialPageParam: 1,
    queryFn: ({ pageParam }) => searchPage({ q: term }, 'users', pageParam),
    getNextPageParam: (page, _pages, previous) => page.has_more ? previous + 1 : undefined,
    staleTime: 60_000
  })
  return { ...query, users: (query.data?.pages ?? []).flatMap((page) => page.users.map(userResult)) }
}

/** The whole apps directory, filtered locally. It's a few dozen apps over 0-based pages. */
export function useAppsDirectory() {
  return useQuery({
    queryKey: ['apps-directory'],
    queryFn: fetchAllApps,
    staleTime: 10 * 60_000
  })
}

async function fetchAllApps(): Promise<DirectoryApp[]> {
  const apps: DirectoryApp[] = []
  for (let page = 0; ; page++) {
    const response = await apiRequest<AppsDirectoryResponse>({
      path: '/apps/directory.json',
      query: { page: page > 0 ? page : undefined },
      priority: 'foreground'
    })
    apps.push(...response.apps)
    if (response.apps.length === 0 || apps.length >= response.total) break
  }
  return apps
}

export function filterApps(apps: readonly DirectoryApp[], text: string): DirectoryApp[] {
  const needle = text.trim().toLowerCase()
  return apps.filter(
    (app) =>
      app.name.toLowerCase().includes(needle) ||
      app.slug.toLowerCase().includes(needle) ||
      (app.description ?? '').toLowerCase().includes(needle)
  )
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}
