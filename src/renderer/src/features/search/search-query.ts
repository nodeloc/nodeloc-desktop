import type { SearchFilters } from './types'

/** Shorter queries don't search (SEARCH-03). */
export const MIN_QUERY_LENGTH = 2

export const EMPTY_FILTERS: SearchFilters = { nodeSlug: '', order: '', period: '' }

/** Counts characters, not UTF-16 units, so "测试" is two. */
export function isSearchable(text: string): boolean {
  return Array.from(text.trim()).length >= MIN_QUERY_LENGTH
}

export interface PostQuery { q: string; node?: string; sort?: 'new'; since?: number }

export function composeQuery(text: string, filters: SearchFilters): PostQuery {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  if (filters.period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  if (filters.period === 'month') start.setDate(1)
  return { q: text.trim(), node: filters.nodeSlug || undefined, sort: filters.order || undefined,
    since: filters.period ? start.getTime() : undefined }
}

/** Words to highlight: the typed text minus any syntax the user wrote by hand. */
export function highlightTerms(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((word) => word && !/^[#@]/.test(word) && !word.includes(':'))
    .map((word) => word.replace(/^"+|"+$/g, ''))
    .filter(Boolean)
}
