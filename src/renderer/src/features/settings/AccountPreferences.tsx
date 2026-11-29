import type { NotificationSettings } from '@shared/bridge'
import { desktopCategories } from '@shared/notification-preferences'
import { NOTIFICATIONS_KEY } from './preferences'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { accountSettingsRequest } from '../../api/account-settings'
import { useErrorMessage } from '../../api/use-error-message'
import { SkeletonLine } from '../../components/Skeleton'
import { Switch } from '../../components/Switch'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { useAuthState } from '../account/use-session'
import styles from './SettingsPage.module.css'

type Delivery = { quiet: boolean; quiet_from: string; quiet_to: string; tz: string }
type AccountSettings = {
  settings: { show_online: boolean; show_joined_nodes: boolean; show_level: boolean; notify: Record<string, boolean> }
  notify_defaults: Record<string, { site: boolean; mail: boolean; tg: boolean }>
  delivery: Delivery
}
const notificationRows = {
  replies: ['reply', 'reply_comment', 'mention'],
  messages: ['message'],
  activity: ['vote', 'follow', 'repost', 'bookmark'],
  nodes: ['watching', 'node_topic', 'node_hot_topic', 'followed_topic', 'node_announce', 'mod'],
  rewards: ['trade', 'energy', 'level'],
  security: ['safe']
}

export function AccountPreferences({ section }: { section: 'profile' | 'notifications' }): React.JSX.Element | null {
  const { t } = useTranslation()
  const auth = useAuthState()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const desktop = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: () => window.nodeloc.notifications.getSettings(),
    enabled: section === 'notifications',
    staleTime: Infinity
  })
  const setDesktop = useMutation({
    mutationFn: (patch: Partial<NotificationSettings>) => window.nodeloc.notifications.updateSettings(patch),
    onSuccess: (next) => client.setQueryData(NOTIFICATIONS_KEY, next),
    onError: (error) => showToast(describe(error), 'danger')
  })
  const key = ['account-settings', auth.username]
  const query = useQuery({
    queryKey: key,
    enabled: auth.status === 'signedIn',
    queryFn: () => accountSettingsRequest<AccountSettings>(auth.username)
  })
  const write = useMutation({
    mutationFn: (patch: Record<string, unknown>) => accountSettingsRequest<AccountSettings>(auth.username, patch),
    onSuccess: (next) => client.setQueryData(key, next),
    onError: (err) => showToast(describe(err), 'danger')
  })
  if (auth.status !== 'signedIn') return null
  if (query.isPending) return <SkeletonLine width={0.4} />
  if (query.isError)
    return (
      <Button size="sm" onClick={() => void query.refetch()}>
        {t('common.retry')}
      </Button>
    )
  const { settings, notify_defaults, delivery } = query.data
  if (section === 'profile')
    return (
      <section>
        <h2 className={styles.sectionTitle}>{t('settings.visibility')}</h2>
        {(['show_joined_nodes', 'show_online'] as const).map((field) => (
          <Switch
            key={field}
            checked={settings[field]}
            disabled={write.isPending}
            onChange={(val) => write.mutate({ [field]: val })}
            label={t('settings.' + field)}
          />
        ))}
      </section>
    )
  return (
    <>
      <section>
        <h2 className={styles.sectionTitle}>{t('settings.delivery')}</h2>
        <Switch
          label={t('settings.quiet')}
          checked={delivery.quiet}
          disabled={write.isPending}
          onChange={(quiet) => write.mutate({ delivery: { quiet } })}
        />
        {delivery.quiet && (
          <div className={styles.times}>
            {(['quiet_from', 'quiet_to'] as const).map((field) => (
              <label key={field}>
                {t('settings.' + field)}
                <input
                  type="time"
                  key={delivery[field]}
                  defaultValue={delivery[field]}
                  disabled={write.isPending}
                  onBlur={(e) => {
                    if (e.target.value && e.target.value !== delivery[field])
                      write.mutate({ delivery: { [field]: e.target.value } })
                  }}
                />
              </label>
            ))}
            {delivery.tz}
          </div>
        )}
      </section>
      <section>
        <h2 className={styles.sectionTitle}>{t('settings.matrix')}</h2>
        <table className={styles.matrix}>
          <thead>
            <tr>
              <th></th>
              {(['site', 'desktop', 'mail'] as const).map((channel) => (
                <th key={channel}>{t('settings.matrixChannels.' + channel)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(notificationRows).map(([label, rows]) => (
              <tr key={label}>
                <th scope="row">{t('settings.matrixRows.' + label)}</th>
                {(['site', 'desktop', 'mail'] as const).map((channel) => {
                  if (channel === 'desktop') {
                    const categories = desktopCategories[label]
                    const flags = categories.map((key) => label === 'security' || !!desktop.data?.categories?.[key])
                    const all = flags.every(Boolean)
                    return (
                      <td key={channel}>
                        <input
                          type="checkbox"
                          checked={all}
                          ref={(e) => {
                            if (e) e.indeterminate = !all && flags.some(Boolean)
                          }}
                          aria-label={t('settings.matrixRows.' + label) + ' · ' + t('settings.matrixChannels.desktop')}
                          disabled={label === 'security' || !desktop.data?.enabled || setDesktop.isPending}
                          onChange={() => {
                            if (desktop.data)
                              setDesktop.mutate({
                                categories: {
                                  ...desktop.data.categories,
                                  ...Object.fromEntries(categories.map((c) => [c, !all]))
                                }
                              })
                          }}
                        />
                      </td>
                    )
                  }
                  const cells = rows
                    .filter((row) => notify_defaults[row])
                    .map((row) => {
                      const id = channel === 'site' ? row : row + '.' + channel
                      return { id, on: settings.notify[id] ?? notify_defaults[row][channel] }
                    })
                  const all = cells.length > 0 && cells.every((cell) => cell.on)
                  const mixed = !all && cells.some((cell) => cell.on)
                  return (
                    <td key={channel}>
                      <input
                        type="checkbox"
                        checked={all}
                        ref={(input) => {
                          if (input) input.indeterminate = mixed
                        }}
                        aria-label={t('settings.matrixRows.' + label) + ' · ' + t('settings.matrixChannels.' + channel)}
                        disabled={!cells.length || write.isPending || label === 'security'}
                        onChange={() =>
                          write.mutate({ notify: Object.fromEntries(cells.map((cell) => [cell.id, !all])) })
                        }
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
