import { useQueryClient } from '@tanstack/react-query'
import { Bell, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { Dialog } from '../../components/Dialog'
import { showToast } from '../../components/toast-store'
import { cx } from '../../lib/cx'
import type { ProfileUser } from './types'
import { userPath } from './use-profile'
import { useAuthState } from '../account/use-session'
import { refreshUserBlock } from '../content/reference-card-key'
import styles from './UserScreenDialog.module.css'

type ScreenLevel = 'normal' | 'ignore'

export function UserScreenDialog({ user, onClose }: { user: ProfileUser; onClose: () => void }): React.JSX.Element {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { username } = useAuthState()
  const errorMessage = useErrorMessage()
  const [level, setLevel] = useState<ScreenLevel>(user.viewer_blocked ? 'ignore' : 'normal')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await apiRequest({
        method: level === 'ignore' ? 'PUT' : 'DELETE',
        path: userPath(user.username) + '/block',
        expectedUsername: username,
        priority: 'user'
      })
      await refreshUserBlock(queryClient, username)
      showToast(t(`profile.screen.saved.${level}`, { username: user.username }), 'success')
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const options: Array<{ level: ScreenLevel; icon: React.JSX.Element; disabled?: boolean }> = [
    { level: 'normal', icon: <Bell /> },
    { level: 'ignore', icon: <EyeOff /> }
  ]

  return (
    <Dialog open onClose={onClose} title={t('profile.screen.title', { username: user.username })} width={440}>
      <form className={styles.form} onSubmit={(event) => void save(event)}>
        <div className={styles.options} role="radiogroup" aria-label={t('profile.screen.level')}>
          {options.map((option) => (
            <button
              key={option.level}
              type="button"
              role="radio"
              aria-checked={level === option.level}
              disabled={option.disabled}
              className={cx(styles.option, level === option.level && styles.selected)}
              onClick={() => setLevel(option.level)}
            >
              <span className={styles.optionIcon}>{option.icon}</span>
              <span>
                <strong>{t(`profile.screen.levels.${option.level}.label`)}</strong>
                <small>{t(`profile.screen.levels.${option.level}.description`)}</small>
              </span>
            </button>
          ))}
        </div>


        {error && <p className={styles.error} role="alert">{error}</p>}

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>{t('profile.screen.save')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
