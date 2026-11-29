import { ApiException, apiRequest } from './client'

const path = '/api/v1/me/settings'

export async function accountSettingsRequest<T>(username: string | undefined, patch?: Record<string, unknown>): Promise<T> {
  if (!username) throw new ApiException({ kind: 'unauthorized' })
  if (!patch) return apiRequest<T>({ path, expectedUsername: username })
  const save = () => apiRequest<T>({ path, expectedUsername: username, method: 'PUT', json: patch, priority: 'user' })
  // The server merges each patch into a full settings row. Serialize desktop writes across windows.
  return navigator.locks ? navigator.locks.request('nodeloc-account-settings-' + username, save) : save()
}
