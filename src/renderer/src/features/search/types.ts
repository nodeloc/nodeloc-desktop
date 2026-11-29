import type { BasicUser, DirectoryApp, SearchPost, TopicListItem } from '../../api/types'

export interface SearchFilters {
  nodeSlug: string
  period: '' | 'today' | 'week' | 'month'
  order: '' | 'new'
}

/** A post hit joined to its topic (the response lists them separately). */
export interface SearchResult {
  post: SearchPost
  topic?: TopicListItem
}

/** `GET /u/search/users.json` */
export interface UserSearchResponse {
  users: BasicUser[]
}

/** `GET /apps/directory.json` — pages are 0-based. */
export interface AppsDirectoryResponse {
  apps: DirectoryApp[]
  total: number
  page: number
  per_page: number
  counts?: Record<string, number>
}
