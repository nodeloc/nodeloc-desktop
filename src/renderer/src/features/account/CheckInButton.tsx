import { CalendarHeart } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiException, apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { IconButton } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { showToast } from '../../components/toast-store'
import styles from './CheckInButton.module.css'

/** The backend measures calendar days in UTC+8. Refresh at its next midnight. */
function untilNextDay(): number {
  const day = 86_400_000
  return day - (Date.now() + 8 * 3_600_000) % day + 1000
}

export function CheckInButton({ userId }: { userId: number }): React.JSX.Element | null {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const queryClient = useQueryClient()
  const statusKey = ['checkin', userId] as const
  const status = useQuery({
    queryKey: statusKey,
    queryFn: () => apiRequest<{ checked_in_today: boolean }>({ path: '/api/v1/checkin' }),
    refetchInterval: untilNextDay,
    refetchOnWindowFocus: 'always'
  })
  const done = status.data?.checked_in_today === true
  const [busy, setBusy] = useState(false)

  const checkIn = async (): Promise<void> => {
    if (done || busy) return
    setBusy(true)
    try {
      const result = await apiRequest<{ points: number; balance: number; day: string }>({
        method: 'POST', path: '/api/v1/checkin', priority: 'user'
      })
      queryClient.setQueryData(statusKey, { checked_in_today: true })
      void queryClient.invalidateQueries({ queryKey: ['points-balance'] })
      showToast(t('account.checkin.success', { points: result.points }), 'success')
    } catch (error) {
      if (error instanceof ApiException && error.error.errorType === 'already_checked_in') {
        queryClient.setQueryData(statusKey, { checked_in_today: true })
        showToast(t('account.checkin.already'))
        return
      }
      const message = error instanceof ApiException && error.error.serverMessage ? error.error.serverMessage : errorMessage(error)
      showToast(t('account.checkin.failed', { message }), 'danger')
    } finally {
      setBusy(false)
    }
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
