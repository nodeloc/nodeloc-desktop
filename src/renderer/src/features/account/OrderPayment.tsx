import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { useOpenLink } from '../../lib/open-link'
import styles from './DeskAccount.module.css'

export interface PromoPricing {
  pricing: { topup_points_per_yuan: number; topup_min_cents: number; topup_max_cents: number }
  pay_types: Record<string, boolean>
}

export function usePaymentOptions() {
  return useQuery({
    queryKey: ['promo-pricing'],
    queryFn: () => apiRequest<PromoPricing>({ path: '/api/v1/promo/pricing' }),
    staleTime: 60_000
  })
}

export function OrderPayment({ number, username, onPaid }: { number: string; username: string; onPaid: () => void }) {
  const { t } = useTranslation()
  const openLink = useOpenLink()
  const describe = useErrorMessage()
  const options = usePaymentOptions()
  const path = '/api/v1/promo/orders/' + encodeURIComponent(number)
  const pay = useMutation({
    mutationFn: (pay_type: string) =>
      apiRequest<{ pay_type: string; pay_info: string }>({
        method: 'POST',
        path: path + '/pay',
        expectedUsername: username,
        json: { pay_type }
      }),
    onSuccess: (info) => {
      if (info.pay_type === 'jump' && /^https?:\/\//i.test(info.pay_info))
        openLink(info.pay_info)
      if (info.pay_type === 'free') onPaid()
    }
  })
  const status = useMutation({
    mutationFn: () => apiRequest<{ order: { status: string } }>({ path, expectedUsername: username }),
    onSuccess: ({ order }) => {
      if (order.status === 'paid') onPaid()
    }
  })
  const types = Object.entries(options.data?.pay_types ?? {}).filter(
    ([key, enabled]) => enabled && (key === 'alipay' || key === 'usdt')
  )
  return (
    <div className={styles.form}>
      <strong>
        {t('deskAccount.payment')} · {number}
      </strong>
      {types.map(([key]) => (
        <Button key={key} disabled={pay.isPending} onClick={() => pay.mutate(key)}>
          {t('deskAccount.payTypes.' + key, { defaultValue: key })}
        </Button>
      ))}
      {options.data && !types.length && <span>{t('deskAccount.noPay')}</span>}
      {pay.data?.pay_info && <p className={styles.breakWord}>{pay.data.pay_info}</p>}
      <Button onClick={() => status.mutate()} disabled={status.isPending}>
        {t('deskAccount.checkPay')}
      </Button>
      {status.data && (
        <small>{t('deskAccount.' + status.data.order.status, { defaultValue: status.data.order.status })}</small>
      )}
      {Boolean(options.error || pay.error || status.error) && (
        <span role="alert">{describe(options.error || pay.error || status.error)}</span>
      )}
      {options.isError && <Button onClick={() => void options.refetch()}>{t('common.retry')}</Button>}
    </div>
  )
}
