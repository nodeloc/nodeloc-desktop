import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { AuthState } from '@shared/bridge'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { AUTH_STATE_KEY, useAuthState, useRequireSignIn } from '../account/use-session'
import { usePostOverrides } from './post-overrides'

interface RemovedBookmark {
  post_id: number
  folder_id: number
  note: string
  created_at: string
  reminder_at?: string
  reminded_at?: string
}
const pending = new Set<string>()

// Feed and reader payloads may contain only the saved flag. The batch endpoint needs the bookmark ID.
async function findBookmark(postId: number, username: string) {
  let before: number | undefined
  do {
    const page = await apiRequest<{ bookmarks: { id: number; post_id: number }[]; next_before?: number }>({
      path: '/api/v1/bookmarks', expectedUsername: username, priority: 'user', query: { limit: 100, before }
    })
    const entry = page.bookmarks.find(b => b.post_id === postId)
    if (entry) return entry.id
    if (!page.next_before || (before && page.next_before >= before)) break
    before = page.next_before
  } while (before)
  return undefined
}

export function useBookmarkToggle(): (postId: number, bookmarked: boolean, bookmarkId?: number) => Promise<void> {
  const client = useQueryClient()
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const requireSignIn = useRequireSignIn()
  const { username } = useAuthState()
  const patch = usePostOverrides(state => state.patch)

  return useCallback(async (postId, bookmarked, bookmarkId) => {
    if (!requireSignIn() || !username) return
    const lock = username + ':' + postId
    if (pending.has(lock)) return
    const sameViewer = () => {
      const auth = client.getQueryData<AuthState>(AUTH_STATE_KEY)
      return auth?.status === 'signedIn' && auth.username === username
    }
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ['topic-list', 'feed', 'bookmarks'] })
      void client.invalidateQueries({ queryKey: ['bookmark-folders'] })
    }
    const request = { expectedUsername: username, priority: 'user' as const }
    const path = '/api/v1/posts/' + postId + '/bookmark'
    pending.add(lock)
    patch(postId, { bookmarked: !bookmarked })
    try {
      let removed: RemovedBookmark[] = []
      if (bookmarked) {
        const id = bookmarkId ?? await findBookmark(postId, username)
        if (id) {
          const data = await apiRequest<{ removed: RemovedBookmark[] }>({
            ...request, path: '/api/v1/bookmarks/remove', method: 'POST', json: { ids: [id] }
          })
          removed = data.removed
        }
      } else await apiRequest({ ...request, method: 'PUT', path })
      if (!sameViewer()) return
      refresh()
      const undo = async () => {
        if (!sameViewer() || pending.has(lock)) return
        pending.add(lock)
        try {
          if (bookmarked) await apiRequest({ ...request, method: 'POST', path: '/api/v1/bookmarks/restore', json: { items: removed } })
          else await apiRequest({ ...request, method: 'DELETE', path })
          if (sameViewer()) {
            patch(postId, { bookmarked })
            refresh()
            showToast(t(bookmarked ? 'interactions.bookmark.added' : 'interactions.bookmark.removed'), 'success')
          }
        } catch (error) { if (sameViewer()) showToast(errorMessage(error), 'danger') }
        finally { pending.delete(lock) }
      }
      showToast(t(bookmarked ? 'interactions.bookmark.removed' : 'interactions.bookmark.added'), 'success',
        !bookmarked || removed.length ? undo : undefined)
    } catch (error) {
      if (sameViewer()) {
        patch(postId, { bookmarked })
        showToast(errorMessage(error), 'danger')
      }
    } finally { pending.delete(lock) }
  }, [client, username, requireSignIn, patch, errorMessage, t])
}
