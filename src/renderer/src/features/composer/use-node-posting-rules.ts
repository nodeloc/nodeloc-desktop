import { useQuery } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'

interface NodePostingPolicy {
  min_tags: number
  tags_restricted: boolean
  tag_options: string[]
}

export function useNodePostingRules(slug: string | undefined) {
  return useQuery({
    queryKey: ['posting-rules', slug],
    enabled: Boolean(slug),
    queryFn: () => apiRequest<{ topic_template: string; posting: NodePostingPolicy }>({
      path: '/api/v1/node-picker/' + encodeURIComponent(slug!), query: { mode: 'post' }
    })
  })
}

export function tagProblem(tags: string[], policy?: NodePostingPolicy): 'min' | 'restricted' | undefined {
  if (!policy) return
  if (tags.length < policy.min_tags) return 'min'
  if (policy.tags_restricted && tags.some(tag => !policy.tag_options.some(option => option.toLowerCase() === tag.toLowerCase()))) return 'restricted'
}
