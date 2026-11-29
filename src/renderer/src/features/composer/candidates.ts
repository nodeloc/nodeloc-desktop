import { apiRequest } from '../../api/client'
import type { UserSearchResponse } from './types'

export async function mentionCandidates(term: string): Promise<UserSearchResponse> {
  const result = await apiRequest<{
    users: Array<{ username: string; name?: string; avatar?: string }>
    groups?: Array<{ name: string; label: string }>
  }>({ path: '/api/v1/mention-candidates', query: { q: term } })
  return {
    users: result.users.map(person => ({ ...person, avatar_template: person.avatar ?? '' })),
    groups: result.groups?.map(group => ({ name: group.name, full_name: group.label }))
  }
}
