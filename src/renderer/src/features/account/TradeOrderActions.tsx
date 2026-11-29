import { useState } from 'react'
import { useQueryClient, useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiRequest } from '../../api/client'
import { useErrorMessage } from '../../api/use-error-message'
import { Button } from '../../components/Button'
import { showToast } from '../../components/toast-store'
import { OrderPayment } from './OrderPayment'
import type { Order } from './TradesPage'
import styles from './DeskAccount.module.css'

const args: Record<string, { path: string; field?: string; required?: boolean }> = {
  ship: { path: 'ship', field: 'delivery_info', required: true },
  confirm: { path: 'confirm' },
  cancel: { path: 'cancel', field: 'reason' },
  remind: { path: 'remind' },
  dispute: { path: 'dispute', field: 'reason', required: true },
  respond: { path: 'dispute/response', field: 'response', required: true },
  resolve: { path: 'resolve', field: 'note', required: true }
}

export function TradeOrderActions({ order, username }: { order: Order; username: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const describe = useErrorMessage()
  const [choice, setChoice] = useState('')
  const [text, setText] = useState('')
  const [outcome, setOutcome] = useState('seller')
  const [refund, setRefund] = useState('')
  const config = args[choice]
  const actions = order.actions ?? []
  const orderKey = ['desk-account', username, 'order', order.id]
  const refresh = () => {
    void client.invalidateQueries({ queryKey: orderKey })
    void client.invalidateQueries({ queryKey: ['desk-account', username, 'orders'] })
  }
  const update = useMutation({
    mutationFn: () => {
      const json: Record<string, string | number> = config.field ? { [config.field]: text.trim() } : {}
      if (choice === 'resolve') {
        json.outcome = outcome
        if (outcome === 'split') json.refund_cents = Math.round(Number(refund) * 100)
      }
      return apiRequest<{ order: Order } | undefined>({
        path: '/api/v1/' + (choice === 'resolve' ? 'admin/' : '') + 'trade-orders/' + order.id + '/' + config.path,
        expectedUsername: username,
        method: choice === 'respond' ? 'PUT' : 'POST',
        json,
        priority: 'user'
      })
    },
    onSuccess: (result) => {
      if (result?.order) client.setQueryData(orderKey, result)
      setChoice('')
      refresh()
      showToast(t('deskAccount.orderUpdated'), 'success')
    }
  })
  const details = [
    ['delivery_info', order.delivery_info],
    ['reason', order.dispute?.reason || order.cancel_reason],
    ['response', order.dispute?.response],
    ['supplement', order.dispute?.supplement],
    ['note', order.dispute?.note]
  ].filter(([, value]) => value)
  return (
    <div className={styles.form}>
      {details.map(([label, value]) => (
        <p key={label}>
          <strong>{t('deskAccount.orderFields.' + label)}</strong> {value}
        </p>
      ))}
      {(order.buyer_fee_cents ?? 0) > 0 && (
        <p>{t('deskAccount.buyerTotal', { sum: ((order.total_cents ?? order.amount_cents) / 100).toFixed(2) })}</p>
      )}
      <div className={styles.actions}>
        {actions
          .filter((action) => args[action] || action === 'pay')
          .map((action) => (
            <Button
              key={action}
              disabled={update.isPending}
              onClick={() => {
                setChoice(action)
                setText('')
                update.reset()
              }}
            >
              {t('deskAccount.orderActions.' + action)}
            </Button>
          ))}
      </div>
      {choice === 'pay' && order.payment_number && (
        <OrderPayment
          username={username}
          number={order.payment_number}
          onPaid={() => {
            setChoice('')
            refresh()
          }}
        />
      )}
      {config && actions.includes(choice) && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault()
            if (!update.isPending) update.mutate()
          }}
        >
          {choice === 'confirm' && <p>{t('deskAccount.confirmReceipt')}</p>}
          {choice === 'resolve' && (
            <label>
              {t('deskAccount.outcome')}
              <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                {['seller', 'buyer', 'split'].map((v) => (
                  <option key={v} value={v}>
                    {t('deskAccount.ruling.' + v)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {choice === 'resolve' && outcome === 'split' && (
            <label>
              {t('deskAccount.refund')}
              <input
                type="number"
                step=".01"
                min=".01"
                max={(order.amount_cents - 1) / 100}
                required
                value={refund}
                onChange={(e) => setRefund(e.target.value)}
              />
            </label>
          )}
          {config.field && (
            <label>
              {t('deskAccount.orderFields.' + config.field)}
              <textarea value={text} required={config.required} onChange={(e) => setText(e.target.value)} />
            </label>
          )}
          {update.isError && <span role="alert">{describe(update.error)}</span>}
          <div className={styles.actions}>
            <Button disabled={update.isPending} onClick={() => setChoice('')}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={update.isPending || (config.required && !text.trim())}>
              {t('deskAccount.orderActions.' + choice)}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
