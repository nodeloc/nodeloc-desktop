import { CalendarHeart, Check } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiException, apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { IconButton } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { showToast } from '../../components/toast-store'
import styles from './CheckInButton.module.css'
import energy from './EnergyPage.module.css'

/** The backend measures calendar days in UTC+8. Refresh at its next midnight. */
function untilNextDay(): number {
  const day = 86_400_000
  return day - (Date.now() + 8 * 3_600_000) % day + 1000
}

interface CheckInStatus {
  checked_in_today: boolean
  today_points?: number
  streak?: number
}

export function CheckInButton({ userId, username, variant }: {
  userId: number
  username?: string
  variant?: 'energy'
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const statusKey = ['checkin', userId] as const
  const status = useQuery({
    queryKey: statusKey,
    queryFn: () => apiRequest<CheckInStatus>({ path: '/api/v1/checkin', expectedUsername: username }),
    refetchInterval: untilNextDay,
    refetchOnWindowFocus: 'always'
  })
  const done = status.data?.checked_in_today === true
  const [busy, setBusy] = useState(false)

  const refresh = () => {
    queryClient.setQueryData<CheckInStatus>(statusKey, (previous) => ({
      ...previous,
      checked_in_today: true,
      streak: previous?.streak === undefined ? undefined : previous.streak + (previous.checked_in_today ? 0 : 1)
    }))
    void queryClient.invalidateQueries({ queryKey: ['points-balance'] })
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) => queryKey[0] === 'desk-account' && String(queryKey[2]).startsWith('points')
    })
  }
  const checkIn = async (): Promise<void> => {
    if (done || busy) return
    setBusy(true)
    try {
      const result = await apiRequest<{ points: number; balance: number; day: string }>({
        method: 'POST', path: '/api/v1/checkin', priority: 'user', expectedUsername: username
      })
      refresh()
      showToast(t('account.checkin.success', { points: result.points }), 'success')
    } catch (error) {
      if (error instanceof ApiException && error.error.errorType === 'already_checked_in') {
        refresh()
        showToast(t('account.checkin.already'))
        return
      }
      const message = error instanceof ApiException && error.error.serverMessage ? error.error.serverMessage : errorMessage(error)
      showToast(t('account.checkin.failed', { message }), 'danger')
    } finally {
      setBusy(false)
    }
  }

  if (variant === 'energy') {
    const data = status.data
    if (!data || (!done && !(data.today_points && data.today_points > 0))) return null
    const streak = data.streak ? ' · ' + t('energyPage.streak', { n: data.streak }) : ''
    return done ? (
      <span className={energy.checked}><Check size={16} />{t('energyPage.checked')}{streak}</span>
    ) : (
      <button type="button" className={energy.checkin} disabled={busy} onClick={() => void checkIn()}>
        <CalendarHeart size={16} />{t('energyPage.checkin', { amount: data.today_points })}{streak}
      </button>
    )
  }
  return (
    <IconButton
      size="sm"
      label={done ? t('account.checkin.done') : t('account.checkin.action')}
      className={done ? undefined : styles.pending}
      disabled={done || busy || status.isPending}
      onClick={() => void checkIn()}
    >
      {busy ? <Spinner size={14} /> : <CalendarHeart strokeWidth={done ? 2 : 2.5} />}
    </IconButton>
  )
}
