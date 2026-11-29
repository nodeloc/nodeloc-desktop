import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { accountSettingsRequest } from '../../api/account-settings'
import { useErrorMessage } from '../../api/use-error-message'
import { showToast } from '../../components/toast-store'
import { useAuthState } from './use-session'
import { referenceCardKey } from '../content/reference-card-key'
import styles from '../../layout/ThemeSwitcher.module.css'

type Mode = 'online' | 'away' | 'hidden'
type Status = { emoji: string; text: string } | null
export function PresenceSwitcher() {
  const { t } = useTranslation()
  const { username } = useAuthState()
  const client = useQueryClient()
  const settingsKey = ['account-settings', username]
  const statusKey = ['account-presence', username]
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => accountSettingsRequest<{ settings: { show_online: boolean } }>(username),
    enabled: !!username
  })
  const status = useQuery({
    queryKey: statusKey,
    queryFn: () => apiRequest<{ status: Status }>({ path: '/api/v1/me/status', expectedUsername: username }),
    enabled: !!username
  })
  const away = status.data?.status?.emoji === '🌙' && ['离开', 'Away'].includes(status.data.status.text)
  const current = settings.data?.settings.show_online === false ? 'hidden' : away ? 'away' : 'online'
  const describe = useErrorMessage()
  const write = useMutation({
    mutationFn: async (mode: Mode) => {
      if (mode === 'away' && !away) {
        await apiRequest({
          path: '/api/v1/me/status',
          expectedUsername: username,
          method: 'PUT',
          json: { emoji: '🌙', text: t('settings.menu.statusText'), clear: 'never' }
        })
      } else if (mode === 'online' && away) {
        await apiRequest({ path: '/api/v1/me/status', expectedUsername: username, method: 'DELETE' })
      }
      if (settings.data?.settings.show_online !== (mode !== 'hidden')) {
        const next = await accountSettingsRequest(username, { show_online: mode !== 'hidden' })
        client.setQueryData(settingsKey, next)
      }
    },
    onError: (e) => showToast(describe(e), 'danger'),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: referenceCardKey(username, 'user', username) })
      void client.invalidateQueries({ queryKey: statusKey })
      void client.invalidateQueries({ queryKey: settingsKey })
    }
  })
  return (
    <div className={styles.switcher} role="radiogroup" aria-label={t('settings.menu.presence')}>
      {(['online', 'away', 'hidden'] as const).map((mode) => (
        <button
          type="button"
          key={mode}
          role="radio"
          className={styles.option + ' ' + (current === mode ? styles.selected : '')}
          aria-checked={current === mode}
          disabled={!status.data || !settings.data || write.isPending}
          onClick={() => write.mutate(mode)}
        >
          {t('settings.menu.' + mode)}
        </button>
      ))}
    </div>
  )
}
