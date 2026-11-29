import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiException, apiRequest } from '../../api/client'
import { siteQuery } from '../../api/site'
import { showToast } from '../../components/toast-store'
import { useComposer, type EditTarget } from './composer-store'
import { useComposerErrorMessage } from './errors'
import { readGate, readPermission } from './read-permission'
import { runFollowUps } from './follow-ups'
import { createLottery, lotteryBody, type LotteryConfig } from './lottery'

/** What an edit can change. Title, node, tags and read permission apply to the first post only. */
export interface EditFields {
  raw: string
  title: string
  categoryId?: number
  tags: string[]
  /** Minimum trust level to read; null = everyone. */
  readPermission: number | null
}

interface EditSource {
  raw: string
  topic?: {
    title: string
    node: string
    tags: string[]
    min_trust_level: number
    login_only: boolean
    mine: boolean
    game_kind: string
    max_trust_level: number
  }
  categoryId?: number
}

/** Posts with images can take the server a while. */
const SAVE_TIMEOUT_MS = 60_000

/** The post's Markdown (and, for a first post, the topic), fetched fresh for every edit. */
export function useEditSource(target: EditTarget) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['composer', 'edit', target.postId],
    queryFn: async (): Promise<EditSource> => {
      const source = await apiRequest<EditSource>({ path: `/api/v1/posts/${target.postId}/raw`, priority: 'user' })
      if (typeof source.raw !== 'string') throw new Error('Post source unavailable')
      if (!source.topic) return source
      const site = await client.ensureQueryData(siteQuery)
      return { ...source, categoryId: site.categories.find(node => node.slug === source.topic?.node)?.id }
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false
  })
}

export function editFieldsFrom(source: EditSource): EditFields {
  const topic = source.topic
  return {
    raw: source.raw,
    title: topic?.title ?? '',
    categoryId: source.categoryId,
    tags: topic?.tags ?? [],
    readPermission: readPermission(topic?.min_trust_level, topic?.login_only)
  }
}

export function sameEditFields(a: EditFields, b: EditFields): boolean {
  return (
    a.raw === b.raw &&
    a.title.trim() === b.title.trim() &&
    a.categoryId === b.categoryId &&
    a.readPermission === b.readPermission &&
    a.tags.length === b.tags.length &&
    a.tags.every((tag, index) => tag === b.tags[index])
  )
}

export interface EditInput {
  target: EditTarget
  /** The values used to identify changed topic settings. */
  baseline: EditFields
  next: EditFields
  editReason: string
  lottery: LotteryConfig | null
}

/** Body and first-post settings are saved in a single PATCH. */
export function useSaveEdit() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const describe = useComposerErrorMessage()

  return useMutation({
    mutationFn: async ({ target, baseline, next, editReason }: EditInput) => {
      if (sameEditFields(baseline, next)) return
      const changes: Record<string, unknown> = { raw: next.raw, reason: editReason.trim() }
      if (target.isFirstPost) {
        if (next.title !== baseline.title) changes.title = next.title.trim()
        if (next.categoryId !== baseline.categoryId) {
          const { categories } = await queryClient.ensureQueryData(siteQuery)
          const node = categories.find((category) => category.id === next.categoryId)
          if (!node) throw new ApiException({ kind: 'invalidRequest' })
          changes.node = node.slug
        }
        if (next.tags.join('\n') !== baseline.tags.join('\n')) changes.tags = next.tags
        if (next.readPermission !== baseline.readPermission) Object.assign(changes, readGate(next.readPermission))
      }
      await apiRequest({ method: 'PATCH', path: `/api/v1/posts/${target.postId}`, json: changes, priority: 'user', timeoutMs: SAVE_TIMEOUT_MS })
    },
    onSuccess: (_result, { target, next, lottery }) => {
      const { session, close } = useComposer.getState()
      if (session?.kind === 'edit' && session.target === target) close()
      void queryClient.invalidateQueries({ queryKey: ['topic', target.topicId] })
      if (target.isFirstPost) void queryClient.invalidateQueries({ queryKey: ['topic-list'] })
      showToast(t('composer.edit.saved'), 'success')

      if (lottery) {
        const body = lotteryBody(lottery, next.title.trim() || target.topicTitle)
        void runFollowUps(
          [
            {
              kind: 'lottery',
              run: async () => {
                await createLottery(target.postId, body)
                void queryClient.invalidateQueries({ queryKey: ['topic', target.topicId] })
              }
            }
          ],
          { describe, created: (kind) => t(`composer.followUp.created.${kind}`) }
        )
      }
    }
  })
}
