import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { apiRequest } from '../../api/client'
import { showToast } from '../../components/toast-store'
import { useWriteErrorMessage } from '../social/use-write-error'
import type { NodeResponse } from './types'

/** Numeric values used by the desktop notification menu. */
export type NotificationLevel = 0 | 1 | 2 | 3

export function normalizeLevel(level: number | null | undefined): NotificationLevel {
  return level === 0 || level === 2 || level === 3 ? level : 1
}

interface Variables {
  slug: string
  categoryId: number
  level: NotificationLevel
}

/** Sets a node's notification level, reflected at once in every `['node', slug]` copy. */
export function useNodeNotificationLevel() {
  const queryClient = useQueryClient()
  const writeError = useWriteErrorMessage()

  return useMutation<unknown, unknown, Variables, { previous: Array<[QueryKey, NodeResponse | undefined]> }>({
    mutationFn: ({ slug, level }) =>
      apiRequest<unknown>({
        method: 'PUT',
        path: `/api/v1/nodes/${encodeURIComponent(slug)}/notification`,
        json: { level: level === 0 ? 'muted' : level === 2 ? 'tracking' : level === 3 ? 'watching' : 'normal' },
        priority: 'user'
      }),
    onMutate: async ({ categoryId, level }) => {
      await queryClient.cancelQueries({ queryKey: ['node'] })
      const previous = queryClient
        .getQueriesData<NodeResponse>({ queryKey: ['node'] })
        .filter(([, data]) => data?.category.id === categoryId)
      for (const [key, data] of previous) {
        if (data) queryClient.setQueryData<NodeResponse>(key, { ...data, category: { ...data.category, notification_level: level } })
      }
      return { previous }
    },
    onError: (error, _variables, context) => {
      for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data)
      showToast(writeError(error), 'danger')
    }
  })
}
